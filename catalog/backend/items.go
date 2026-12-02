package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	"time"
)

type Equipment struct {
	ID   int    `json:"id"`
	Name string `json:"name"`
}

type Catalog struct {
	db *sql.DB
}

func (catalog Catalog) list(ctx context.Context) ([]Equipment, error) {
	rows, err := catalog.db.QueryContext(ctx, "SELECT id, name FROM items ORDER BY id")
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := make([]Equipment, 0)
	for rows.Next() {
		var item Equipment
		if err := rows.Scan(&item.ID, &item.Name); err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

func (catalog Catalog) serveItems(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	if r.Method != http.MethodGet {
		w.Header().Set("Allow", http.MethodGet)
		w.WriteHeader(http.StatusMethodNotAllowed)
		json.NewEncoder(w).Encode(map[string]string{"error": "Разрешён только GET"})
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()
	items, err := catalog.list(ctx)
	if err != nil {
		log.Printf("catalog query failed: %v", err)
		w.WriteHeader(http.StatusServiceUnavailable)
		json.NewEncoder(w).Encode(map[string]string{"error": "База данных временно недоступна"})
		return
	}
	if err := json.NewEncoder(w).Encode(items); err != nil {
		log.Printf("catalog response failed: %v", err)
	}
}
