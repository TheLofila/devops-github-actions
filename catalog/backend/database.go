package main

import (
	"database/sql"
	"net"
	"net/url"
	"os"
	"time"

	_ "github.com/lib/pq"
)

func setting(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}

func openDatabase() (*sql.DB, error) {
	address := url.URL{
		Scheme:   "postgres",
		Host:     net.JoinHostPort(setting("DB_HOST", "db"), setting("DB_PORT", "5432")),
		User:     url.UserPassword(setting("DB_USER", "romanov"), setting("DB_PASSWORD", "")),
		Path:     "/" + setting("DB_NAME", "catalogdb"),
		RawQuery: "sslmode=disable&connect_timeout=5",
	}
	db, err := sql.Open("postgres", address.String())
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(5)
	db.SetMaxIdleConns(2)
	db.SetConnMaxLifetime(5 * time.Minute)
	return db, nil
}
