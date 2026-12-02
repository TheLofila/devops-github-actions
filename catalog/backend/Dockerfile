FROM golang:1.22-alpine AS builder
WORKDIR /src

COPY backend/ ./
# Зависимость проверена по go.sum и сохранена в vendor.
RUN --network=none CGO_ENABLED=0 GOOS=linux go build -mod=vendor -trimpath -buildvcs=false -ldflags="-s -w" -o /out/catalog .

# Компилятор и оболочка не входят в образ для запуска.
FROM gcr.io/distroless/static-debian12:nonroot
WORKDIR /app
COPY --from=builder /out/catalog /app/catalog
COPY frontend/ /app/public/
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/app/catalog"]
