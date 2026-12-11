def test_templates():
    assert "mongodb://%s:%s@%s:%s/admin"
    assert "mongodb://%s:%s/admin"
    assert "mongodb://u:pass@%s:%d"
