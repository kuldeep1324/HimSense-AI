import sys
import os

# Allow importing corridors_config from ml/
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "../../..")))

from backend.app.db.database import get_db_connection
from ml.corridors_config import CORRIDORS


def init_and_seed_db():
    conn = get_db_connection()
    cur = conn.cursor()

    print("1. Enabling PostGIS extension...")
    cur.execute("CREATE EXTENSION IF NOT EXISTS postgis;")

    print("2. Creating core spatial tables...")
    cur.execute("""
        CREATE TABLE IF NOT EXISTS risk_zones (
            id SERIAL PRIMARY KEY,
            corridor VARCHAR(50) NOT NULL,
            location_name VARCHAR(120) NOT NULL,
            geom GEOGRAPHY(Point, 4326) NOT NULL,
            lat DOUBLE PRECISION NOT NULL,
            lon DOUBLE PRECISION NOT NULL,
            slope_deg DOUBLE PRECISION NOT NULL,
            historical_slides INT DEFAULT 0,
            risk_score INT DEFAULT 25,
            risk_level VARCHAR(20) DEFAULT 'Low',
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(corridor, location_name)
        );
    """)
    cur.execute("CREATE INDEX IF NOT EXISTS idx_risk_zones_geom ON risk_zones USING GIST(geom);")

    cur.execute("""
        CREATE TABLE IF NOT EXISTS road_disruptions (
            id SERIAL PRIMARY KEY,
            corridor VARCHAR(50) NOT NULL,
            location_name VARCHAR(120) NOT NULL,
            geom GEOGRAPHY(Point, 4326) NOT NULL,
            lat DOUBLE PRECISION NOT NULL,
            lon DOUBLE PRECISION NOT NULL,
            disruption_type VARCHAR(50) NOT NULL,
            severity VARCHAR(20) NOT NULL,
            description TEXT,
            alternate_route_available BOOLEAN DEFAULT FALSE,
            is_active BOOLEAN DEFAULT TRUE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    """)
    cur.execute("CREATE INDEX IF NOT EXISTS idx_road_disruptions_geom ON road_disruptions USING GIST(geom);")

    cur.execute("""
        CREATE TABLE IF NOT EXISTS travel_advisories (
            id SERIAL PRIMARY KEY,
            corridor VARCHAR(50) NOT NULL,
            segment_name VARCHAR(120) NOT NULL,
            advisory_level VARCHAR(50) NOT NULL,
            message TEXT NOT NULL,
            issued_by VARCHAR(80) DEFAULT 'HimSense AI System',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    """)

    print("3. Seeding all Himachal Pradesh National Highway risk zones...")
    for corridor_id, corridor_data in CORRIDORS.items():
        for wp in corridor_data["waypoints"]:
            base_score = min(90, int(wp["slope_deg"] * 1.2 + wp["hist_slides"] * 2))
            risk_level = "High" if base_score >= 70 else ("Moderate" if base_score >= 40 else "Low")

            cur.execute("""
                INSERT INTO risk_zones (
                    corridor, location_name, geom, lat, lon, slope_deg, historical_slides, risk_score, risk_level
                )
                VALUES (
                    %s, %s, ST_SetSRID(ST_MakePoint(%s, %s), 4326)::geography, %s, %s, %s, %s, %s, %s
                )
                ON CONFLICT (corridor, location_name) DO UPDATE SET
                    slope_deg = EXCLUDED.slope_deg,
                    historical_slides = EXCLUDED.historical_slides,
                    risk_score = EXCLUDED.risk_score,
                    risk_level = EXCLUDED.risk_level,
                    updated_at = CURRENT_TIMESTAMP;
            """, (
                corridor_id, wp["name"], wp["lon"], wp["lat"],
                wp["lat"], wp["lon"], wp["slope_deg"], wp["hist_slides"], base_score, risk_level
            ))


    print("4. Seeding sample road disruptions & travel advisories...")
    cur.execute("SELECT COUNT(*) AS cnt FROM road_disruptions;")
    if cur.fetchone()["cnt"] == 0:
        cur.execute("""
            INSERT INTO road_disruptions (
                corridor, location_name, geom, lat, lon, disruption_type, severity, description, alternate_route_available
            )
            VALUES
            (
                'NH-3', 'Pandoh Dam Stretch', ST_SetSRID(ST_MakePoint(77.0603, 31.6712), 4326)::geography,
                31.6712, 77.0603, 'Roadwork', 'Moderate',
                'Single-lane slope stabilization work active; expect 20-30 min delays.', TRUE
            ),
            (
                'NH-3', 'Mandi (6-Mile / 7-Mile)', ST_SetSRID(ST_MakePoint(76.9320, 31.7087), 4326)::geography,
                31.7087, 76.9320, 'Rockfall Watch', 'High',
                'Loose boulders reported after rain; avoid night travel on this stretch.', TRUE
            );
        """)

    cur.execute("SELECT COUNT(*) AS cnt FROM travel_advisories;")
    if cur.fetchone()["cnt"] == 0:
        cur.execute("""
            INSERT INTO travel_advisories (corridor, segment_name, advisory_level, message, issued_by)
            VALUES
            (
                'NH-3', 'Mandi to Aut Tunnel', 'Proceed with Caution',
                'Steep unstable slopes near Pandoh & Hanogi. Monitor live weather XAI before departure.',
                'HimSense AI Advisory Engine'
            );
        """)

    conn.commit()

    # Verify seeded counts
    for table in ["risk_zones", "road_disruptions", "travel_advisories"]:
        cur.execute(f"SELECT COUNT(*) AS cnt FROM {table};")
        print(f"   -> {table}: {cur.fetchone()['cnt']} rows")

    cur.close()
    conn.close()
    print("\nPhase 3 Database setup & seeding complete!")


if __name__ == "__main__":
    init_and_seed_db()
