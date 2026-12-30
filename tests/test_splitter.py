import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from muse_video_cli import split_script, build_project  # noqa: E402


def test_hindi_split():
    text = "पहला वाक्य यहाँ है। दूसरा वाक्य भी यहाँ है। तीसरा वाक्य अंतिम है।"
    chunks = split_script(text, 4)
    assert chunks
    assert "पहला" in chunks[0]


def test_long_sentence_splits():
    text = " ".join(["शब्द"] * 100) + "।"
    chunks = split_script(text, 8)
    assert len(chunks) >= 4


def test_project_prompts_have_consistency():
    project = build_project("एक जहाज मिला। कोई इंसान नहीं था।", 8, "9:16",
                            "Same captain in every scene.", "Cinematic documentary.", "Test")
    assert project["scenes"]
    assert "Same captain" in project["scenes"][0]["prompt"]
    assert project["scenes"][0]["duration"] == 8


if __name__ == "__main__":
    test_hindi_split(); test_long_sentence_splits(); test_project_prompts_have_consistency()
    print("All splitter tests passed.")
