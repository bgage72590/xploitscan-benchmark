# Synthetic connection-string templates. Not copied from any project.

def urls():
    a = "mongodb://%s:%s@%s:%s/admin"
    b = "mongodb://%s:%s/admin"
    c = "mongodb://u:pass@%s:%d"
    d = "mongodb://<user>:password@db.example.com/admin"
    e = "mongodb://user:password@db.example.com/admin"
    f = "mongodb://admin:changeme@db.example.com:27017/app"
    return a, b, c, d, e, f
