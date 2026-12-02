CREATE TABLE IF NOT EXISTS items (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0)
);

INSERT INTO items (name) VALUES
    ('Механическая клавиатура'),
    ('Беспроводная мышь'),
    ('Монитор 24 дюйма');
