-- Saved route problems
CREATE TABLE IF NOT EXISTS route_problems (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(100),
    warehouse   JSONB NOT NULL,  -- {lat, lng, label}
    stops       JSONB NOT NULL,  -- [{lat, lng, label}, ...]
    created_at  TIMESTAMP DEFAULT NOW()
);

-- Algorithm results for each problem
CREATE TABLE IF NOT EXISTS route_results (
    id            SERIAL PRIMARY KEY,
    problem_id    INTEGER REFERENCES route_problems(id) ON DELETE CASCADE,
    algorithm     VARCHAR(30) NOT NULL,  -- dijkstra, astar, nearest_neighbour, two_opt
    stop_order    JSONB NOT NULL,        -- ordered list of stop labels
    total_dist_km NUMERIC(10,4),
    exec_time_ms  NUMERIC(10,3),
    edges         JSONB,                 -- [{from, to, dist}, ...] for map drawing
    created_at    TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_results_problem ON route_results(problem_id);