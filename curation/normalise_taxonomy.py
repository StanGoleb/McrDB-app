#!/usr/bin/env python3
"""Repair the genus and species parsed out of the NCBI organism string.

mcrdb_genus and mcrdb_species are split off src_organism by taking the first
token as the genus and the first two as the binomial. That is right for
"Escherichia coli" and wrong for every organism string that does not begin with
a genus, which is how a filter list offering "bacterial genera" came to offer
hospital, synthetic, Expression, Cloning, Vector, bacterium and uncultured.

Three kinds of string are wrong, and they need different answers:

  a genus is present, just not first
      "Candidatus Symbiopectobacterium sp. NZEC151" -> Symbiopectobacterium
      "uncultured Klebsiella sp."                   -> Klebsiella
      "[Pasteurella] aerogenes"                     -> Pasteurella
    NCBI brackets a genus whose placement is disputed; the name is still the
    name, so the brackets are dropped rather than the record.

  no organism is named at all
      "Expression vector pUC57-Kan-mcr-1", "Cloning vector pGDP2",
      "synthetic construct", "hospital metagenome", "uncultured bacterium",
      "bacterium 19NY03SH02"
    These get NULL. A vector is not a bacterium and a metagenome is not an
    organism, so no genus is the honest answer; the raw string stays in
    src_organism and the record stays in every count.

  a taxon is named, but above the rank of genus
      "Enterobacteriaceae bacterium DFI.7.85", "Gammaproteobacteria bacterium"
    The -aceae ending is a family and -bacteria a class, and NCBI writes
    "<taxon> bacterium" precisely to say the genus is not known. Real names, but
    a genus column that offers Gammaproteobacteria is offering something that
    cannot be picked as a genus, so these get NULL too.

  a genus is named but the species is not
      "uncultured Klebsiella sp." names the genus and explicitly refuses the
    species, so mcrdb_species becomes NULL instead of "uncultured Klebsiella".

Only rows whose current genus is one of the known-bad values are touched, so
re-running cannot drift the 29,600 rows that were parsed correctly. Nothing is
deleted and no row is filtered out: the two derived columns are relabelled and
that is all.

Usage: python3 app/curation/normalise_taxonomy.py data/proteins.sqlite [--dry-run]
"""
import re
import sqlite3
import sys

# Genus values that are not a genus. Anything outside this set is left alone.
BAD_GENERA = {
    "hospital", "synthetic", "bacterium", "uncultured",
    "Candidatus", "Cloning", "Expression", "Vector", "[Pasteurella]",
    "Enterobacteriaceae", "Aeromonadaceae", "Moraxellaceae",
    "Betaproteobacteria", "Gammaproteobacteria",
}

# Endings that place a name above the rank of genus: family, order, class,
# phylum. Checked against the whole name, so a genus is never caught by them.
ABOVE_GENUS = re.compile(r"(aceae|ales|ineae|bacteria|bacteriia|ota|otina)$")

# Words that mark a string as naming no organism.
NOT_AN_ORGANISM = re.compile(
    r"^(synthetic construct|.*\bvector\b|.*\bmetagenome\b|uncultured bacterium|bacterium\s)",
    re.IGNORECASE,
)

# A genus reads as a capitalised word, optionally bracketed by NCBI to mark a
# disputed placement. "sp." and "spp." are refusals to name a species.
GENUS = re.compile(r"^\[?([A-Z][a-z]{2,})\]?$")
NO_SPECIES = re.compile(r"^(sp|spp|cf|aff)\.?$", re.IGNORECASE)
SKIP_FIRST = re.compile(r"^(Candidatus|uncultured|unidentified)$", re.IGNORECASE)


def parse(organism):
    """(genus, species) for an organism string, or (None, None) if it names none."""
    organism = (organism or "").strip()
    if not organism or NOT_AN_ORGANISM.match(organism):
        return None, None

    tokens = organism.split()
    # Step past a qualifier such as Candidatus or uncultured to reach the genus.
    while tokens and SKIP_FIRST.match(tokens[0]):
        tokens.pop(0)
    if not tokens:
        return None, None

    match = GENUS.match(tokens[0])
    if not match:
        return None, None
    genus = match.group(1)
    if ABOVE_GENUS.search(genus):
        return None, None

    if len(tokens) < 2 or NO_SPECIES.match(tokens[1]) or not tokens[1][:1].islower():
        return genus, None
    return genus, f"{genus} {tokens[1]}"


def main(db_path, dry_run):
    con = sqlite3.connect(db_path)
    rows = con.execute(
        "SELECT rowid, src_organism, mcrdb_genus, mcrdb_species FROM proteins "
        f"WHERE mcrdb_genus IN ({','.join('?' * len(BAD_GENERA))})",
        sorted(BAD_GENERA),
    ).fetchall()

    updates, summary = [], {}
    for rowid, organism, genus, species in rows:
        new_genus, new_species = parse(organism)
        if (new_genus, new_species) == (genus, species):
            continue
        updates.append((new_genus, new_species, rowid))
        key = (genus, species, new_genus, new_species)
        summary[key] = summary.get(key, 0) + 1

    for (og, os_, ng, ns), n in sorted(summary.items(), key=lambda kv: -kv[1]):
        print(f"  {n:5d}  {og} / {os_}  ->  {ng} / {ns}")
    print(f"  {len(updates)} rows{' (dry run, nothing written)' if dry_run else ''}")

    if not dry_run:
        con.executemany(
            "UPDATE proteins SET mcrdb_genus = ?, mcrdb_species = ? WHERE rowid = ?", updates)
        con.commit()
    con.close()


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("-")]
    main(args[0], "--dry-run" in sys.argv)
