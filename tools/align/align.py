"""Aligns the Clementine Vulgate with the Greek and writes data/alignments/<book>.json.

Run by hand: python align.py <directory with the Robinson-Pierpont CSV files>

For the Greek each Latin verse becomes {"g": [...], "w": [...]}:
  g  the Greek words of the verse: "chapter.verse.first-last" ranges into the source text,
     or "+word" for a Byzantine reading the critical text lacks;
  w  for word-level books, one entry per Latin word: indices into g (after expanding the
     ranges), "·" for an uncertain link, "—" for no Greek counterpart.
For Wujek, in data/alignments/wujek/, a verse is only the list w, with indices into its words.
"""

import csv
import json
import math
import re
import sys
import tempfile
import unicodedata
from collections import Counter, defaultdict
from difflib import SequenceMatcher
from pathlib import Path

import numpy as np
from eflomal import Aligner

ROOT = Path(__file__).resolve().parents[2]
TEXTS = ROOT / "content" / "texts"
OUTPUT = ROOT / "data" / "alignments"

NEW_TESTAMENT = dict(zip(
    "mt mc lc io act rm 1cor 2cor gal eph phil col 1th 2th 1tim 2tim tit phlm hbr iac "
    "1pt 2pt 1io 2io 3io iud apc".split(),
    "MAT MAR LUK JOH ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAM "
    "1PE 2PE 1JO 2JO 3JO JUD REV".split()))
# Outside the New Testament only these were translated from, or close to, the Greek.
WORD_LEVEL = {*NEW_TESTAMENT, "ps", "tb", "idt", "sap", "sir", "bar", "1mcc", "2mcc"}

# Greek chapters in the order of the Vulgate, where the Septuagint arranges a book differently.
PARTS = {
    "ier": [("ier", c) for c in [*range(1, 26), *range(32, 52), *range(26, 32), 52]],
    "3rg": [("3rg", c) for c in [*range(1, 20), 21, 20, 22]],
    "esr": [("esr", c) for c in range(1, 11)],
    "neh": [("esr", c) for c in range(11, 24)],
    "dn": [*(("dn", c) for c in range(1, 13)), ("sus", None), ("bel", None)],
    "bar": [("bar", None), ("epier", None)],
}
# Jerome rendered these two freely, so a link needs support from the lexicon.
LOOSE = {"tb", "idt"}
# Verses that share less vocabulary than this are left without Greek.
MIN_VERSE_SCORE = 0.16
# Where the printed numbers agree as well, less is enough; in the New Testament nothing is.
MIN_NUMBERED_SCORE = 0.05
SAME_NUMBER_BONUS = 0.8
MIN_LINK_SCORE = 0.12


def load(text, book):
    path = TEXTS / text / f"{book}.json"
    return json.loads(path.read_text("utf-8"))["chapters"] if path.exists() else None


def strip(word):
    plain = unicodedata.normalize("NFD", word.lower())
    return "".join(c for c in plain if c.isalpha()).replace("ς", "σ")


def latin_words(verse):
    return re.findall(r"[^\W\d_]+", " ".join(verse["lines"]))


def latin_stem(word):
    word = strip(word).replace("æ", "ae").replace("œ", "oe").replace("j", "i").replace("v", "u")
    if len(word) > 5 and word.endswith("que"):
        word = word[:-3]
    return word[:5]


def latin_stems(words):
    """Stems with the index of the word each came from; "tecum" counts as "cum te"."""
    stems = []
    for i, word in enumerate(words):
        if re.fullmatch(r"(me|te|se|nobis|vobis|quo|qua|quibus)cum", word.lower()):
            stems += [(latin_stem("cum"), i), (latin_stem(word[:-3]), i)]
        else:
            stems.append((latin_stem(word), i))
    return stems


def read_lemmas():
    """Lemmas of the New Testament forms that have only one."""
    lemmas = defaultdict(set)
    for book in NEW_TESTAMENT:
        for verse in (v for chapter in load("sblgnt", book) for v in chapter if v):
            for form, lemma, *_ in verse:
                lemmas[strip(form)].add(strip(lemma))
    return {form: next(iter(found)) for form, found in lemmas.items() if len(found) == 1}


def reference(book, verse):
    """The Vulgate "chapter.verse" a Greek verse claims by its printed number, if any."""
    place = next((w.ref[0] for w in verse if w.ref[1] is not None), None)
    if place and book == "neh":
        c, v = place.split(":")[-1].split(".")
        return f"{int(c) - 10}.{v}"
    if place and book == "prv":
        return "{}.{}".format(*proverbs_place(*map(int, place.split("."))))
    if place and place.startswith("epier:"):
        return f"6.{place.rpartition('.')[2]}"
    return place if place and ":" not in place else None


class Word:
    def __init__(self, ref, stem):
        self.ref, self.stem = ref, stem


def proverbs_place(c, v):
    """The Vulgate place of a verse of Proverbs; Swete runs 30,1-31,9 into chapter 24."""
    if c == 24 and v > 23:
        for last, chapter, first, start in (
                (37, 30, 1, 24), (49, 24, 23, 38), (68, 30, 15, 50), (77, 31, 1, 69)):
            if v <= last:
                return chapter, first + v - start
    return (31, v - 18) if c == 29 and v > 27 else (c, v)


def greek_verses(book, lemmas, byzantine):
    """The Greek verses of a book in Vulgate order, as lists of Word."""
    def stem(form):
        return lemmas.get(strip(form), strip(form))[:6]

    if book not in NEW_TESTAMENT:
        for source, only in PARTS.get(book, [(book, None)]):
            for c, verses in enumerate(load("swete", source) or [], 1):
                if only not in (None, c):
                    continue
                for v, verse in enumerate(verses or [], 1):
                    prefix = f"{source}:" if source != book else ""
                    if verse:
                        yield [Word((f"{prefix}{c}.{v}", i), stem(f)) for i, f in enumerate(verse)]
        return
    readings = defaultdict(dict)
    with open(byzantine / f"{NEW_TESTAMENT[book]}.csv", encoding="utf-8-sig") as file:
        for row in csv.DictReader(file):
            readings[int(row["chapter"])][int(row["verse"])] = row["text"].split()
    for c, verses in enumerate(load("sblgnt", book), 1):
        for v in range(1, max(len(verses), *readings[c]) + 1):
            verse = (verses[v - 1] if v <= len(verses) else None) or []
            words = [Word((f"{c}.{v}", i), strip(w[1])[:6]) for i, w in enumerate(verse)]
            extra = readings[c].get(v, [])
            merged = []
            matcher = SequenceMatcher(None, [strip(w[0]) for w in verse],
                                      [strip(w) for w in extra], autojunk=False)
            for tag, a1, a2, b1, b2 in matcher.get_opcodes():
                merged += words[a1:a2]
                if tag == "insert":
                    merged += [Word((f"+{w}", None), stem(w)) for w in extra[b1:b2]]
            if merged:
                yield merged


def word_links(pairs):
    """Aligns (latin, greek) stem lists. Returns forward and reverse links per pair."""
    with tempfile.TemporaryDirectory() as folder:
        files = [Path(folder) / name for name in ("la", "grc", "fwd", "rev")]
        for side, file in enumerate(files[:2]):
            file.write_text("\n".join(" ".join(pair[side]) for pair in pairs) + "\n", "utf-8")
        with open(files[0], encoding="utf-8") as la, open(files[1], encoding="utf-8") as grc:
            Aligner().align(la, grc, links_filename_fwd=str(files[2]),
                            links_filename_rev=str(files[3]), quiet=True)
        return [[{tuple(map(int, link.split("-"))) for link in line.split()}
                 for line in file.read_text("utf-8").splitlines()] for file in files[2:]]


def lexicon(pairs, forward, reverse):
    """How strongly two stems belong together: the Dice coefficient of their links."""
    joint, latin, greek = Counter(), Counter(), Counter()
    for (la, grc), fwd, rev in zip(pairs, forward, reverse):
        latin.update(la)
        greek.update(grc)
        joint.update((la[i], grc[j]) for i, j in fwd & rev)
    table = defaultdict(dict)
    for (l, g), n in joint.items():
        if n > 1 or latin[l] == greek[g] == 1:
            table[l][g] = 2 * n / (latin[l] + greek[g])
    total = sum(latin.values())
    weight = {w: min(1.0, math.log(total / n) / 8) for counts in (latin, greek)
              for w, n in counts.items()}
    return table, weight


def similarity(la, grc, table, weight):
    """Summed best matches in both directions, and the weight they could have reached."""
    best_latin, best_greek = [0.0] * len(la), [0.0] * len(grc)
    for i, l in enumerate(la):
        row = table.get(l)
        if not row:
            continue
        for j, g in enumerate(grc):
            score = row.get(g, 0.0)
            best_latin[i] = max(best_latin[i], score)
            best_greek[j] = max(best_greek[j], score)
    weights = [weight.get(w, 1.0) for w in (*la, *grc)]
    return sum(s * w for s, w in zip(best_latin + best_greek, weights)), sum(weights)


def score_matrix(latin, greek, table, weight):
    """Returns a function giving the similarity of latin[i:i+m] and greek[j:j+n] for all i, j."""
    la_ids = {w: i for i, w in enumerate({w for verse in latin for w in verse})}
    grc_ids = {w: i for i, w in enumerate({w for verse in greek for w in verse})}
    scores = np.zeros((len(la_ids), len(grc_ids)), dtype=np.float32)
    for l, row in table.items():
        for g, score in row.items():
            if l in la_ids and g in grc_ids:
                scores[la_ids[l], grc_ids[g]] = score

    def counts(verses, ids):
        matrix = np.zeros((len(verses), len(ids)), dtype=np.float32)
        for i, verse in enumerate(verses):
            for w in verse:
                matrix[i, ids[w]] += weight.get(w, 1.0)
        return matrix

    la_counts, grc_counts = counts(latin, la_ids), counts(greek, grc_ids)
    # The best match of each stem within each verse of the other language.
    la_best = np.stack([scores[:, [grc_ids[w] for w in verse]].max(1) for verse in greek], 1)
    grc_best = np.stack([scores[[la_ids[w] for w in verse]].max(0) for verse in latin])

    def join(matrix, size, axis, combine):
        if size == 1:
            return matrix
        first = [slice(None)] * 2
        second = [slice(None)] * 2
        first[axis], second[axis] = slice(None, -1), slice(1, None)
        return combine(matrix[tuple(first)], matrix[tuple(second)])

    def similarity_of(m, n, cost):
        la, grc = join(la_counts, m, 0, np.add), join(grc_counts, n, 0, np.add)
        matched = la @ join(la_best, n, 1, np.maximum)
        matched += join(grc_best, m, 0, np.maximum) @ grc.T
        return matched - cost * (la.sum(1)[:, None] + grc.sum(1)[None, :])

    return similarity_of, la_counts.sum(1), grc_counts.sum(1)


def match_verses(latin, greek, same, table, weight, band=130, cost=0.15):
    """Monotone alignment of two verse lists in steps of at most two verses.

    same: the pairs (i, j) whose printed chapter and verse agree.
    """
    similarity_of, la_full, grc_full = score_matrix(latin, greek, table, weight)
    steps = {(m, n): similarity_of(m, n, cost).tolist()
             for m, n in ((1, 1), (1, 2), (2, 1)) if m <= len(latin) and n <= len(greek)}
    la_gap, grc_gap = (-cost * la_full).tolist(), (-cost * grc_full).tolist()
    best = {(0, 0): (0.0, None)}
    ratio = len(greek) / len(latin)
    for i in range(len(latin) + 1):
        for j in range(max(0, int(i * ratio) - band), min(len(greek), int(i * ratio) + band) + 1):
            options = []
            if (i - 1, j) in best:
                options.append((best[i - 1, j][0] + la_gap[i - 1], (1, 0)))
            if (i, j - 1) in best:
                options.append((best[i, j - 1][0] + grc_gap[j - 1], (0, 1)))
            for (m, n), scores in steps.items():
                if (i - m, j - n) in best:
                    penalty = 0.3 if m + n > 2 else 0
                    score = best[i - m, j - n][0] + scores[i - m][j - n] - penalty
                    if (i - m, j - n) in same:
                        score += SAME_NUMBER_BONUS
                    options.append((score, (m, n)))
            if options:
                best[i, j] = max(options)
    beads, position = [], (len(latin), len(greek))
    while position != (0, 0):
        di, dj = best[position][1]
        i, j = position
        beads.append((range(i - di, i), range(j - dj, j)))
        position = (i - di, j - dj)
    return beads[::-1]


def split_point(la_length, grc_length, links):
    """Where the Greek of two joined Latin verses divides."""
    def crossing(cut):
        return sum((i < la_length) != (j < cut) for i, j in links)
    return min(range(grc_length + 1), key=lambda cut: (crossing(cut), abs(cut - grc_length / 2)))


def encode(words):
    runs = []
    for word in words:
        place, index = word.ref
        if index is not None and runs and runs[-1][0] == place and runs[-1][2] == index - 1:
            runs[-1][2] = index
        else:
            runs.append([place, index, index])
    return [p if a is None else f"{p}.{a}-{b}" for p, a, b in runs]


def write(folder, book, chapters):
    folder.mkdir(parents=True, exist_ok=True)
    rows = ",\n".join("[\n" + ",\n".join(
        json.dumps(v, ensure_ascii=False, separators=(",", ":")) for v in chapter) + "\n]"
        for chapter in chapters)
    (folder / f"{book}.json").write_text(f'{{"book":"{book}","chapters":[{rows}]}}\n', "utf-8")


def align_wujek():
    """Both texts already share the Vulgate numbering, so verses pair by number."""
    result, places, pairs, owners = {}, [], [], []
    for path in sorted((TEXTS / "wujek").glob("*.json")):
        book = path.stem
        polish = load("wujek", book)
        result[book] = [[None] * len(chapter) for chapter in load("vulgata", book)]
        for c, chapter in enumerate(load("vulgata", book)):
            for v, verse in enumerate(chapter):
                if c < len(polish) and v < len(polish[c]) and polish[c][v]:
                    stems = latin_stems(latin_words(verse))
                    places.append((book, c, v, len(latin_words(verse))))
                    pairs.append(([s for s, _ in stems],
                                  [strip(w)[:5] for w in latin_words(polish[c][v])]))
                    owners.append([i for _, i in stems])
    forward, reverse = word_links(pairs)
    table, _ = lexicon(pairs, forward, reverse)
    for (book, c, v, size), owner, (la, pl), fwd, rev in zip(
            places, owners, pairs, forward, reverse):
        links = [[] for _ in range(size)]
        for i, j in sorted(fwd | rev):
            if (i, j) in fwd & rev or table[la[i]].get(pl[j], 0) >= MIN_LINK_SCORE:
                if j not in links[owner[i]]:
                    links[owner[i]].append(j)
        linked = {owner[i] for i, _ in fwd | rev}
        result[book][c][v] = [
            found or ("·" if i in linked else "—") for i, found in enumerate(links)]
    for book, chapters in result.items():
        write(OUTPUT / "wujek", book, chapters)


def main():
    byzantine = Path(sys.argv[1])
    lemmas = read_lemmas()
    books = {}
    for path in sorted((TEXTS / "vulgata").glob("*.json")):
        book = path.stem
        greek = list(greek_verses(book, lemmas, byzantine))
        if book == "prv":
            greek.sort(key=lambda verse: proverbs_place(*map(int, verse[0].ref[0].split("."))))
        if greek:
            chapters = load("vulgata", book)
            latin = [(c, v, latin_words(verse)) for c, chapter in enumerate(chapters)
                     for v, verse in enumerate(chapter)]
            books[book] = chapters, latin, greek

    # First lexicon: chapters with equal verse counts, verse by verse.
    pairs = []
    for book, (chapters, latin, greek) in books.items():
        by_ref = {verse[0].ref[0]: verse for verse in greek if verse[0].ref[1] is not None}
        sizes = Counter(ref.rpartition(".")[0] for ref in by_ref)
        for c, v, words in latin:
            verse = by_ref.get(f"{c + 1}.{v + 1}")
            if verse and abs(sizes[str(c + 1)] - len(chapters[c])) <= 1:
                pairs.append(([s for s, _ in latin_stems(words)], [w.stem for w in verse]))
    print(len(pairs), "verse pairs to start from")

    beads = {}
    for _ in range(2):
        links = word_links(pairs)
        table, weight = lexicon(pairs, *links)
        pairs, owners = [], []
        for book, (_, latin, greek) in books.items():
            stems = [[s for s, _ in latin_stems(words)] for *_, words in latin]
            greek_stems = [[w.stem for w in verse] for verse in greek]
            places = {f"{c + 1}.{v + 1}": i for i, (c, v, _) in enumerate(latin)}
            same = {(places[p], j) for j, verse in enumerate(greek)
                    if (p := reference(book, verse)) in places}
            beads[book] = match_verses(stems, greek_stems, same, table, weight)
            for la_range, grc_range in beads[book]:
                if not la_range or not grc_range:
                    continue
                la = [s for i in la_range for s in stems[i]]
                grc = [s for j in grc_range for s in greek_stems[j]]
                score, full = similarity(la, grc, table, weight)
                needed = MIN_VERSE_SCORE
                if len(la_range) == len(grc_range) == 1 and (la_range[0], grc_range[0]) in same:
                    needed = 0 if book in NEW_TESTAMENT else MIN_NUMBERED_SCORE
                if score / full >= needed:
                    pairs.append((la, grc))
                    owners.append((book, la_range, grc_range))
        print(len(pairs), "verse pairs matched")

    forward, reverse = word_links(pairs)
    table, _ = lexicon(pairs, forward, reverse)
    result = {book: [[None] * len(chapter) for chapter in chapters]
              for book, (chapters, *_) in books.items()}
    for (book, la_range, grc_range), (la, grc), fwd, rev in zip(owners, pairs, forward, reverse):
        _, latin, greek = books[book]
        words = [w for j in grc_range for w in greek[j]]
        sure = {(i, j) for i, j in fwd | rev
                if (i, j) in fwd & rev and book not in LOOSE or table[la[i]].get(grc[j], 0) >= MIN_LINK_SCORE}
        # From here on the links count Latin words, not stems.
        joined = latin_stems([w for i in la_range for w in latin[i][2]])
        sure = {(joined[i][1], j) for i, j in sure}
        linked = {joined[i][1] for i, _ in fwd | rev}
        # A variant reading is kept only where it explains a Latin word.
        used = {j for _, j in sure}
        kept = [j for j, word in enumerate(words) if word.ref[1] is not None or j in used]
        first = len(latin[la_range[0]][2])
        cut = len(kept)
        if len(la_range) == 2:
            cut = split_point(first, len(kept), [(i, kept.index(j)) for i, j in sure])
        for part, verse_index in enumerate(la_range):
            c, v, latin_verse = latin[verse_index]
            mine = kept[:cut] if part == 0 else kept[cut:]
            if not mine:
                continue
            entry = {"g": encode([words[j] for j in mine])}
            if book in WORD_LEVEL:
                entry["w"] = []
                for i in range(len(latin_verse)):
                    at = i + part * first
                    found = [mine.index(j) for a, j in sorted(sure) if a == at and j in mine]
                    entry["w"].append(found or ("·" if at in linked else "—"))
            result[book][c][v] = entry

    for book, chapters in result.items():
        write(OUTPUT, book, chapters)
        verses = [v for chapter in chapters for v in chapter]
        words = [w for v in verses if v for w in v.get("w", [])]
        linked = sum(isinstance(w, list) for w in words) / len(words) if words else 0
        print(f"{book}: {sum(map(bool, verses))}/{len(verses)} verses, {linked:.0%} words")


main()
align_wujek()
