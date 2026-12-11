package middleware

import "crypto/tls"

func TestSkip(t *testing.T) {
	cfg := &tls.Config{InsecureSkipVerify: true}
	_ = cfg
}
