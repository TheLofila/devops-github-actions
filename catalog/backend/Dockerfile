FROM golang:1.22-alpine AS builder
WORKDIR /src

# Сначала зависимости: правки кода не сбрасывают этот слой кэша.
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/ ./
# Без CGO бинарнику не нужна системная C-библиотека.
RUN CGO_ENABLED=0 GOOS=linux go build -mod=readonly -trimpath -buildvcs=false -ldflags="-s -w" -o /out/catalog .

# Компилятор и оболочка не входят в образ для запуска.
FROM gcr.io/distroless/static-debian12:nonroot
WORKDIR /app
COPY --from=builder /out/catalog /app/catalog
COPY frontend/ /app/public/
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/app/catalog"]
