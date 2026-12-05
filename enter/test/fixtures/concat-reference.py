"""Read-only oracle: execute the original Concat conversion scripts on shared fixtures."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys

sys.dont_write_bytecode = True
reference, work = map(Path, sys.argv[1:3])
scripts = reference / "skills/seo-audit/scripts"
expected = "8bf9a6584156bb8ed6906690d0c9d34e4bc45fbc"
head = subprocess.check_output(["git", "-C", str(reference), "rev-parse", "HEAD"], text=True).strip()
assert head == expected, "Wrong Concat reference revision"
names = ["seo_audit.sh", "lighthouse/seo_audit.sh", "run_seomator_core.sh", "seomator_common.py", "aggregate_seomator.py", "merge_seomator_into_pc.py", "filter_pc_to_clear.py"]
hashes = {}
for name in names:
    relative = "skills/seo-audit/scripts/" + name
    original = subprocess.check_output(["git", "-C", str(reference), "show", "HEAD:" + relative])
    assert original == (scripts / name).read_bytes(), "Modified Concat reference source"
    hashes[name] = hashlib.sha256(original).hexdigest()
sys.path.insert(0, str(scripts))
from aggregate_seomator import build_final_result
from merge_seomator_into_pc import merge_seomator_into_pc
from filter_pc_to_clear import build_clear_aggregation

results = []
for fixture in json.load(sys.stdin):
    raw = work / "seomator.json"
    pc = work / "pc.json"
    final_path = work / "final_report.json"
    raw.write_text(json.dumps(fixture["seomator"]), encoding="utf-8")
    pc.write_text(json.dumps(fixture["pc"]), encoding="utf-8")
    final = build_final_result(raw, 1, 12)
    final["source_report"] = "seomator.json"
    final_path.write_text(json.dumps(final), encoding="utf-8")
    merge_seomator_into_pc(pc, final_path, lighthouse_categories=["seo"], issue_limit=40, pass_limit=50)
    merged = json.loads(pc.read_text(encoding="utf-8"))
    results.append({"name": fixture["name"], "final": final, "merged": merged, "clear": build_clear_aggregation(merged), "filter_only": build_clear_aggregation(fixture["pc"])})
print(json.dumps({"reference_commit": head, "source_sha256": hashes, "cases": results}, ensure_ascii=False))
