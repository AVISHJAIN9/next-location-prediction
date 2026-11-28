"""
backend/tests/test_model_accuracy.py
Pytest verifying model accuracy across all 7 model configurations
on a fixed 2,000-row test sample with a fast 2.0 pp tolerance.
"""
import pytest
from scripts.verify_model_accuracy import run_evaluation


def test_model_accuracy_sample_2000():
    """
    Evaluates all 7 model variants on a fixed 2,000-row test sample (seed 0).
    Verifies that all models pass within 2.0 pp of delivered benchmark numbers.
    """
    passed, results, elapsed = run_evaluation(
        sample_limit=2000,
        seed=0,
        tolerance_pp=2.0,
        tolerance_mrr=0.0200,
    )
    assert passed is True, "One or more models failed accuracy verification within 2.0 pp tolerance"
    assert len(results) == 7
    for res in results:
        assert res["status"] == "PASS", f"Model {res['model']} failed accuracy check"
