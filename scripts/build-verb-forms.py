"""Index standard present-tense forms of course verbs from the Kaikki Dutch export."""

import argparse
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
OUTSIDE_COURSE = {"hagelen", "motregenen", "onweren", "regenen", "sneeuwen"}
EXCLUDED_TAGS = {
    "archaic", "colloquial", "dated", "dialectal", "formal", "Flanders", "imperative",
    "majestic", "negative", "obsolete", "rare", "subjunctive", "subordinate-clause",
}
# The course teaches these alternatives in Lessons 4 and 11.
VARIANTS = {
    "hebben": {"u": ["hebt", "heeft"]},
    "zijn": {"u": ["bent"]},
    "kunnen": {"jij": ["kunt", "kan"], "u": ["kunt", "kan"], "question": ["kun", "kan"]},
    "willen": {"jij": ["wilt", "wil"], "u": ["wilt", "wil"]},
    "zullen": {"jij": ["zult", "zal"], "u": ["zult", "zal"], "question": ["zul", "zal"]},
}
BASE_FIELDS = {
    "ik": {"first-person", "singular"},
    "jij": {"second-person", "singular"},
    "hij": {"third-person", "singular"},
    "plural": {"plural"},
}
SPELLING = re.compile(r"[a-zà-öø-ÿ]+(?: [a-zà-öø-ÿ]+)?", re.I)


def forms_for(entry):
    forms = {key: [] for key in BASE_FIELDS}
    for item in entry.get("forms", []):
        tags = set(item.get("tags", []))
        text = item["form"]
        if "present" not in tags or tags & EXCLUDED_TAGS or not SPELLING.fullmatch(text):
            continue
        for key, required in BASE_FIELDS.items():
            allowed = required | {"present", "main-clause", "indicative"}
            if required <= tags <= allowed and text not in forms[key]:
                forms[key].append(text)
    if not all(forms.values()):
        return None

    # Kaikki puts both regular jij and inverted jij under the same tags.
    # The first listed form is the ordinary subject-first form.
    forms["jij"] = forms["jij"][:1]
    forms["u"] = forms["jij"]
    forms["question"] = forms["ik"]
    return {**forms, **VARIANTS.get(entry["word"], {})}


def build(words, dictionary):
    verbs = {word["nl"]: word["id"] for word in words
             if word["kind"] == "verb" and word["nl"] not in OUTSIDE_COURSE
             and not any(form["label"] == "Base form" for form in word["forms"])}
    entries = {}
    with dictionary.open(encoding="utf-8") as stream:
        for line in stream:
            entry = json.loads(line)
            if entry["word"] in verbs and entry["pos"] == "verb":
                forms = forms_for(entry)
                if forms:
                    entries.setdefault(verbs[entry["word"]], forms)
    return dict(sorted(entries.items()))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dictionary", type=Path)
    args = parser.parse_args()
    words = json.loads((ROOT / "content/words.json").read_text(encoding="utf-8"))
    output = build(words, args.dictionary)
    (ROOT / "content/verb-forms.json").write_text(
        json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"Indexed present-tense forms for {len(output)} course verbs.")
