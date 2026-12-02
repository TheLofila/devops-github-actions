package main

import (
	"context"
	"io"
	"log"
	"net/http"
	"os"
	"time"
)

func main() {
	if len(os.Args) > 1 && os.Args[1] == "--healthcheck" {
		client := http.Client{Timeout: 4 * time.Second}
		response, err := client.Get("http://127.0.0.1:" + setting("HTTP_PORT", "8080") + "/health")
		if err != nil {
			log.Fatal(err)
		}
		response.Body.Close()
		if response.StatusCode != http.StatusOK {
			log.Fatalf("health endpoint returned HTTP %d", response.StatusCode)
		}
		return
	}

	db, err := openDatabase()
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()

	catalog := Catalog{db: db}
	routes := http.NewServeMux()
	routes.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
		defer cancel()
		if err := db.PingContext(ctx); err != nil {
			http.Error(w, "PostgreSQL unavailable", http.StatusServiceUnavailable)
			return
		}
		io.WriteString(w, "ok\n")
	})
	routes.HandleFunc("/api/items", catalog.serveItems)
	routes.Handle("/", http.FileServer(http.Dir(setting("STATIC_DIR", "/app/public"))))

	server := &http.Server{
		Addr:              ":" + setting("HTTP_PORT", "8080"),
		Handler:           routes,
		ReadHeaderTimeout: 5 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	log.Printf("Romanov equipment catalog: listening on %s", server.Addr)
	log.Fatal(server.ListenAndServe())
}
