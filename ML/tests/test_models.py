import pytest

from tensorforce_ml.models import validate_symbol


def test_validate_symbol_accepts_tickers():
    assert validate_symbol(" infy.ns ") == "INFY.NS"
    assert validate_symbol("^NSEI") == "^NSEI"
    assert validate_symbol("M&M") == "M&M"
    assert validate_symbol("ARE&M") == "ARE&M"


@pytest.mark.parametrize("symbol", ["", "../etc", "AAPL/../x", "A" * 40])
def test_validate_symbol_rejects_path_like_input(symbol):
    with pytest.raises(ValueError):
        validate_symbol(symbol)
