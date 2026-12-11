"""Regenerate the selected pipeline diagram and its layout previews."""
from pathlib import Path
import runpy

runpy.run_path(str(Path(__file__).with_name("generate-pipeline-variants.py")))
