"""Compatibility shim: canonical backtest code lives in ML/model2/Backtest.py."""
import importlib.util
import pathlib

_SHARED = pathlib.Path(__file__).resolve().parent.parent / "model2" / "Backtest.py"
_spec = importlib.util.spec_from_file_location("_shared_backtest", _SHARED)
_module = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_module)

for _name in dir(_module):
    if not _name.startswith("_"):
        globals()[_name] = getattr(_module, _name)

del _name
