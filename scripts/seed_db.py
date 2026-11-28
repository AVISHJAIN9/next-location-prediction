import json
import math
import os
import random
import sys
from datetime import datetime, timedelta, timezone

# Add backend and workspace root to path
CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.abspath(os.path.join(CURRENT_DIR, ".."))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

import bcrypt
from backend.app.core.spatial import haversine_km, latlng_to_h3
from backend.app.db.session import SessionLocal
from backend.app.models.checkin import CheckIn
from backend.app.models.feedback import Feedback
from backend.app.models.metrics import ModelMetric
from backend.app.models.place import Place
from backend.app.models.prediction import PredictionLog
from backend.app.models.privacy import PrivacyConsent
from backend.app.models.user import User
from scripts.data_pipeline import rebuild_feature_store, rebuild_sessions_and_splits


def get_password_hash(password: str) -> str:
    """Generates bcrypt hash for passwords."""
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


# 40 Realistic Places across Bengaluru (Lat: 12.91–13.02, Lon: 77.55–77.68)
RAW_PLACES = [
    # Transit Hubs & Metro Stations
    {"place_id": "plc_metro_indiranagar", "name": "Indiranagar Metro Station", "category": "Metro Station", "lat": 12.9783, "lon": 77.6387},
    {"place_id": "plc_metro_mg_road", "name": "MG Road Metro Station", "category": "Metro Station", "lat": 12.9756, "lon": 77.6066},
    {"place_id": "plc_metro_cubbon", "name": "Cubbon Park Metro Station", "category": "Metro Station", "lat": 12.9808, "lon": 77.5971},
    {"place_id": "plc_metro_bypl", "name": "Baiyappanahalli Metro Terminal", "category": "Metro Station", "lat": 12.9908, "lon": 77.6528},
    {"place_id": "plc_transit_koramangala", "name": "Koramangala Bus Station", "category": "Metro Station", "lat": 12.9345, "lon": 77.6189},
    {"place_id": "plc_metro_trinity", "name": "Trinity Circle Metro Station", "category": "Metro Station", "lat": 12.9729, "lon": 77.6171},

    # Homes / Residences for Demo Personas
    {"place_id": "plc_home_aarav", "name": "Aarav Residence (Indiranagar 100ft)", "category": "Home", "lat": 12.9719, "lon": 77.6412},
    {"place_id": "plc_home_maya", "name": "Maya Hostel (Jayanagar 4th Block)", "category": "Home", "lat": 12.9298, "lon": 77.5835},
    {"place_id": "plc_home_rohan", "name": "Rohan Apartment (Koramangala 4th Block)", "category": "Home", "lat": 12.9332, "lon": 77.6315},
    {"place_id": "plc_home_priya", "name": "Priya Studio (HSR Layout Sector 1)", "category": "Home", "lat": 12.9121, "lon": 77.6445},

    # Offices & Co-working
    {"place_id": "plc_office_manyata", "name": "Manyata Tech Park (Building 3)", "category": "Office", "lat": 13.0182, "lon": 77.6205},
    {"place_id": "plc_office_bagmane", "name": "Bagmane Tech Park (Constellation)", "category": "Office", "lat": 12.9801, "lon": 77.6742},
    {"place_id": "plc_cowork_wework_galaxy", "name": "WeWork Galaxy Residency Road", "category": "Office", "lat": 12.9712, "lon": 77.6098},
    {"place_id": "plc_cowork_indiranagar", "name": "91springboard Indiranagar", "category": "Office", "lat": 12.9765, "lon": 77.6451},
    {"place_id": "plc_office_ecospace", "name": "RGA Tech Park Bellandur", "category": "Office", "lat": 12.9168, "lon": 77.6782},

    # Cafes
    {"place_id": "plc_cafe_third_wave_indira", "name": "Third Wave Coffee Indiranagar", "category": "Cafe", "lat": 12.9715, "lon": 77.6398},
    {"place_id": "plc_cafe_blue_tokai_kora", "name": "Blue Tokai Coffee Koramangala", "category": "Cafe", "lat": 12.9351, "lon": 77.6234},
    {"place_id": "plc_cafe_dyu_art", "name": "Dyu Art Cafe Koramangala", "category": "Cafe", "lat": 12.9362, "lon": 77.6162},
    {"place_id": "plc_cafe_starbucks_church", "name": "Starbucks Church Street", "category": "Cafe", "lat": 12.9748, "lon": 77.6042},
    {"place_id": "plc_cafe_aroma_hsr", "name": "Aroma Cafe HSR Layout", "category": "Cafe", "lat": 12.9152, "lon": 77.6418},

    # Gyms & Fitness Centers
    {"place_id": "plc_gym_cult_indiranagar", "name": "Cult.fit Indiranagar Center", "category": "Gym", "lat": 12.9698, "lon": 77.6425},
    {"place_id": "plc_gym_cult_koramangala", "name": "Cult.fit Koramangala 80ft", "category": "Gym", "lat": 12.9378, "lon": 77.6256},
    {"place_id": "plc_gym_golds_hsr", "name": "Gold's Gym HSR Layout", "category": "Gym", "lat": 12.9141, "lon": 77.6385},
    {"place_id": "plc_gym_slam_jayanagar", "name": "Slam Fitness Jayanagar", "category": "Gym", "lat": 12.9325, "lon": 77.5812},

    # Universities & Colleges
    {"place_id": "plc_univ_christ", "name": "Christ University Main Campus", "category": "University", "lat": 12.9343, "lon": 77.6059},
    {"place_id": "plc_univ_rvce", "name": "RV College Campus Annex", "category": "University", "lat": 12.9238, "lon": 77.5612},
    {"place_id": "plc_univ_iisc_gate", "name": "IISc Bangalore South Gate", "category": "University", "lat": 13.0165, "lon": 77.5685},

    # Parks & Outdoors
    {"place_id": "plc_park_cubbon", "name": "Cubbon Park Botanical Garden", "category": "Park", "lat": 12.9763, "lon": 77.5929},
    {"place_id": "plc_park_lalbagh", "name": "Lalbagh Glass House Grounds", "category": "Park", "lat": 12.9507, "lon": 77.5848},
    {"place_id": "plc_park_indiranagar_def", "name": "Defence Colony Children Park", "category": "Park", "lat": 12.9741, "lon": 77.6492},

    # Restaurants
    {"place_id": "plc_rest_meghana_indira", "name": "Meghana Foods Indiranagar", "category": "Restaurant", "lat": 12.9734, "lon": 77.6402},
    {"place_id": "plc_rest_toscano_ub", "name": "Toscano UB City", "category": "Restaurant", "lat": 12.9718, "lon": 77.5958},
    {"place_id": "plc_rest_truffles_kora", "name": "Truffles Koramangala 5th Block", "category": "Restaurant", "lat": 12.9348, "lon": 77.6215},
    {"place_id": "plc_rest_nagarjuna_res", "name": "Nagarjuna Restaurant Residency Rd", "category": "Restaurant", "lat": 12.9702, "lon": 77.6085},
    {"place_id": "plc_rest_ctr_malleswaram", "name": "Shri Sagar (CTR) Margosa", "category": "Restaurant", "lat": 13.0012, "lon": 77.5701},

    # Shopping Malls & Bookstores
    {"place_id": "plc_mall_phoenix", "name": "Phoenix Marketcity Whitefield", "category": "Shopping Mall", "lat": 12.9958, "lon": 77.6965},
    {"place_id": "plc_mall_forum_kora", "name": "Nexus Koramangala Mall", "category": "Shopping Mall", "lat": 12.9349, "lon": 77.6112},
    {"place_id": "plc_book_blossom", "name": "Blossom Book House Church St", "category": "Bookstore", "lat": 12.9751, "lon": 77.6038},
    {"place_id": "plc_book_champaca", "name": "Champaca Bookstore Edward Rd", "category": "Bookstore", "lat": 12.9845, "lon": 77.5985},

    # Healthcare / Hospitals
    {"place_id": "plc_hosp_manipal_oldair", "name": "Manipal Hospital Old Airport Rd", "category": "Hospital", "lat": 12.9585, "lon": 77.6502},
]


def seed_database():
    """
    Main seeding routine: creates demo users, places, check-ins, runs pipeline,
    and populates metrics and privacy consents.
    """
    db = SessionLocal()
    try:
        print("[1/6] Seeding 5 Demo Users...")
        demo_users_data = [
            ("Aarav Sharma", "aarav@demo.local", "Daily Commuter"),
            ("Maya Nair", "maya@demo.local", "University Student"),
            ("Rohan Verma", "rohan@demo.local", "Remote Developer"),
            ("Priya Menon", "priya@demo.local", "Fitness & Cafe Enthusiast"),
            ("New User", "coldstart@demo.local", "Cold-Start Persona (0 check-ins)"),
        ]

        shared_password_hash = get_password_hash("password123")
        user_objects = []

        for name, email, persona in demo_users_data:
            user = db.query(User).filter(User.email == email).first()
            if not user:
                user = User(
                    name=name,
                    email=email,
                    password_hash=shared_password_hash,
                    is_demo=True,
                )
                db.add(user)
                db.flush()
            user_objects.append(user)

        db.commit()
        print(f"  -> Seeded {len(user_objects)} demo users successfully.")

        print("[2/6] Seeding 40 Bengaluru Places with H3 spatial metadata...")
        transit_coords = [
            (p["lat"], p["lon"]) for p in RAW_PLACES if p["category"] == "Metro Station"
        ]

        for p_data in RAW_PLACES:
            lat = p_data["lat"]
            lon = p_data["lon"]
            h3_cell = latlng_to_h3(lat, lon, res=8)

            # Nearest transit distance
            transit_dist = min(haversine_km(lat, lon, t_lat, t_lon) for t_lat, t_lon in transit_coords)

            # POI density within 500m
            poi_density = sum(
                1 for other in RAW_PLACES
                if other["place_id"] != p_data["place_id"]
                and haversine_km(lat, lon, other["lat"], other["lon"]) <= 0.5
            )

            existing_place = db.query(Place).filter(Place.place_id == p_data["place_id"]).first()
            if not existing_place:
                place = Place(
                    place_id=p_data["place_id"],
                    name=p_data["name"],
                    category=p_data["category"],
                    lat=lat,
                    lon=lon,
                    h3_cell=h3_cell,
                    poi_density_500m=poi_density,
                    nearest_transit_dist=round(transit_dist, 3),
                    popularity_count=0,
                    unique_users_count=0,
                )
                db.add(place)
            else:
                existing_place.h3_cell = h3_cell
                existing_place.poi_density_500m = poi_density
                existing_place.nearest_transit_dist = round(transit_dist, 3)

        db.commit()
        print(f"  -> Seeded {len(RAW_PLACES)} places with H3 cells and transit distances.")

        print("[3/6] Generating realistic chronological check-in history (~900+ visits over 60 days)...")
        # Wipe old check-ins for clean seeding
        db.query(CheckIn).delete()
        db.commit()

        # Place lookup map
        all_places_map = {p.place_id: p for p in db.query(Place).all()}

        # 60 days ending today
        end_date = datetime.now(timezone.utc).replace(hour=20, minute=0, second=0, microsecond=0, tzinfo=None)
        start_date = end_date - timedelta(days=60)

        # Persona itineraries
        # User 1: Aarav (Commuter)
        # Weekday: Home (08:00) -> Metro Indiranagar (08:45) -> Bagmane Office (09:30) -> Third Wave Cafe (13:15) -> Metro Indiranagar (18:00) -> Home (19:00)
        # Weekend: Home (10:00) -> Dyu Art Cafe (11:30) -> Cubbon Park (15:00) -> Meghana Foods (19:30) -> Home (21:30)
        u1_weekday_seq = ["plc_home_aarav", "plc_metro_indiranagar", "plc_office_bagmane", "plc_cafe_third_wave_indira", "plc_metro_indiranagar", "plc_home_aarav"]
        u1_weekend_seq = ["plc_home_aarav", "plc_cafe_dyu_art", "plc_park_cubbon", "plc_rest_meghana_indira", "plc_home_aarav"]

        # User 2: Maya (Student)
        # Weekday: Home (08:30) -> Metro Trinity (09:00) -> Christ University (09:45) -> Blossom Book House (14:30) -> Starbucks Church (16:00) -> Home (18:30)
        # Weekend: Home (11:00) -> Lalbagh Park (12:30) -> Forum Mall (16:00) -> Truffles (18:30) -> Home (20:30)
        u2_weekday_seq = ["plc_home_maya", "plc_metro_trinity", "plc_univ_christ", "plc_book_blossom", "plc_cafe_starbucks_church", "plc_home_maya"]
        u2_weekend_seq = ["plc_home_maya", "plc_park_lalbagh", "plc_mall_forum_kora", "plc_rest_truffles_kora", "plc_home_maya"]

        # User 3: Rohan (Remote Dev)
        # Weekday: Home (09:00) -> WeWork Galaxy (10:00) -> Blue Tokai Cafe (14:00) -> Cult Indiranagar (18:00) -> Nagarjuna (20:00) -> Home (22:00)
        # Weekend: Home (11:00) -> Third Wave (12:00) -> Defence Park (16:00) -> Toscano UB (19:30) -> Home (22:00)
        u3_weekday_seq = ["plc_home_rohan", "plc_cowork_wework_galaxy", "plc_cafe_blue_tokai_kora", "plc_gym_cult_indiranagar", "plc_rest_nagarjuna_res", "plc_home_rohan"]
        u3_weekend_seq = ["plc_home_rohan", "plc_cafe_third_wave_indira", "plc_park_indiranagar_def", "plc_rest_toscano_ub", "plc_home_rohan"]

        # User 4: Priya (Fitness & Cafe Enthusiast)
        # Weekday: Home (06:30) -> Cult Gym Koramangala (07:15) -> Aroma Cafe (09:30) -> RGA Tech Park (10:45) -> Blue Tokai (16:30) -> Home (19:00)
        # Weekend: Home (08:00) -> Lalbagh Park (09:00) -> Dyu Art Cafe (11:30) -> Champaca Book (15:00) -> Home (18:00)
        u4_weekday_seq = ["plc_home_priya", "plc_gym_cult_koramangala", "plc_cafe_aroma_hsr", "plc_office_ecospace", "plc_cafe_blue_tokai_kora", "plc_home_priya"]
        u4_weekend_seq = ["plc_home_priya", "plc_park_lalbagh", "plc_cafe_dyu_art", "plc_book_champaca", "plc_home_priya"]

        user_routines = [
            (user_objects[0], u1_weekday_seq, u1_weekend_seq),
            (user_objects[1], u2_weekday_seq, u2_weekend_seq),
            (user_objects[2], u3_weekday_seq, u3_weekend_seq),
            (user_objects[3], u4_weekday_seq, u4_weekend_seq),
        ]

        random.seed(42)
        total_checkins_generated = 0

        for current_day_idx in range(60):
            current_date = start_date + timedelta(days=current_day_idx)
            is_weekend = current_date.weekday() >= 5

            # Random daily weather in Bengaluru
            temp_base = random.uniform(22.0, 31.5)
            is_rain_day = random.random() < 0.20

            for user_obj, weekday_seq, weekend_seq in user_routines:
                # 12% chance a user has a quiet day at home with no external check-ins (gap > 24h)
                if random.random() < 0.12 and current_day_idx not in (0, 59):
                    continue

                seq = weekend_seq if is_weekend else weekday_seq

                # Jitter start time between 7:30 and 9:30 AM
                minute_offset = random.randint(-20, 25)
                cursor_time = current_date.replace(hour=8, minute=30) + timedelta(minutes=minute_offset)

                for place_id in seq:
                    # 92% adherence to routine (occasional variation)
                    chosen_place_id = place_id
                    if random.random() > 0.92:
                        candidates = [p for p in RAW_PLACES if p["place_id"] != place_id]
                        chosen_place_id = random.choice(candidates)["place_id"]

                    place_ref = all_places_map[chosen_place_id]
                    # Slight GPS jitter within venue (~5-15 meters)
                    lat_jitter = place_ref.lat + random.uniform(-0.00012, 0.00012)
                    lon_jitter = place_ref.lon + random.uniform(-0.00012, 0.00012)

                    chk = CheckIn(
                        user_id=user_obj.id,
                        place_id=chosen_place_id,
                        lat=round(lat_jitter, 6),
                        lon=round(lon_jitter, 6),
                        h3_cell=place_ref.h3_cell,
                        timestamp=cursor_time,
                        split_tag="train",  # Will be assigned chronologically by pipeline
                        temperature=round(temp_base + random.uniform(-2.0, 2.0), 1),
                        is_raining=is_rain_day and random.random() < 0.6,
                    )
                    db.add(chk)
                    total_checkins_generated += 1

                    # Advance cursor time by 1.5 to 3.5 hours
                    dwell_minutes = random.randint(90, 210)
                    cursor_time += timedelta(minutes=dwell_minutes)

        db.commit()
        print(f"  -> Generated {total_checkins_generated} check-ins for demo users.")

        print("[4/6] Executing Data Pipeline: Rebuilding sessions and train/val/test splits...")
        session_stats = rebuild_sessions_and_splits(db)
        print(f"  -> Sessions created: {session_stats['sessions_created']}")
        print(f"  -> Split distribution: {session_stats['split_totals']}")

        print("[5/6] Executing Feature Store Aggregator (Train-split statistics)...")
        feature_counts = rebuild_feature_store(db)
        print(f"  -> Feature Store counts: {feature_counts}")

        print("[6/6] Seeding Privacy Consents, Model Metrics, and Predictions Log...")
        # Privacy Consents
        db.query(PrivacyConsent).delete()
        for i, user_obj in enumerate(user_objects):
            # Users 1-3 opted in, Users 4-5 pending
            opted_in = i < 3
            db.add(PrivacyConsent(
                user_id=user_obj.id,
                location_tracking_allowed=opted_in,
                analytics_allowed=opted_in,
                consent_version="1.0",
            ))

        # Model Metrics: 7 official delivered benchmark models from results_table.csv
        db.query(ModelMetric).delete()
        metrics_data = [
            ("MostFrequent", "baseline", 0.3204, 0.6535, 0.7509, 0.4675, 1.2, False),
            ("Markov-1", "v1.0", 0.2651, 0.5111, 0.6126, 0.3816, 2.4, False),
            ("Markov+User", "v1.5", 0.3315, 0.6812, 0.7780, 0.4868, 3.1, False),
            ("XGBoost", "v2.0", 0.3554, 0.6401, 0.7286, 0.4861, 8.4, False),
            ("GRU", "v2.2", 0.3438, 0.6426, 0.7349, 0.4810, 14.5, False),
            ("Ens(XGB+GRU)", "v2.5", 0.3706, 0.6690, 0.7572, 0.5058, 16.8, False),
            ("Ens(+Markov+User)", "v3.0", 0.3681, 0.6935, 0.7905, 0.5135, 18.2, True),
        ]
        for name, ver, a1, a5, a10, mrr, lat, active in metrics_data:
            db.add(ModelMetric(
                model_name=name,
                model_version=ver,
                acc_at_1=a1,
                acc_at_5=a5,
                acc_at_10=a10,
                mrr=mrr,
                avg_latency_ms=lat,
                source="test_set_final",
                is_active=active,
            ))

        # Seed Predictions Log & Feedback (~20 sample rows)
        db.query(Feedback).delete()
        db.query(PredictionLog).delete()

        pred_samples = [
            (user_objects[0].id, "plc_home_aarav", "plc_metro_indiranagar", 0.65, ["plc_metro_indiranagar", "plc_office_bagmane", "plc_cafe_third_wave_indira"], "plc_metro_indiranagar", True, "Right on track for morning commute."),
            (user_objects[0].id, "plc_metro_indiranagar", "plc_office_bagmane", 0.72, ["plc_office_bagmane", "plc_cafe_third_wave_indira", "plc_home_aarav"], "plc_office_bagmane", True, "Office arrival predicted accurately."),
            (user_objects[1].id, "plc_home_maya", "plc_metro_trinity", 0.58, ["plc_metro_trinity", "plc_univ_christ", "plc_book_blossom"], "plc_metro_trinity", True, "Transit choice matches routine."),
            (user_objects[1].id, "plc_univ_christ", "plc_book_blossom", 0.48, ["plc_book_blossom", "plc_cafe_starbucks_church", "plc_home_maya"], "plc_book_blossom", True, "Afternoon study visit."),
            (user_objects[2].id, "plc_home_rohan", "plc_cowork_wework_galaxy", 0.62, ["plc_cowork_wework_galaxy", "plc_cafe_blue_tokai_kora", "plc_gym_cult_indiranagar"], "plc_cowork_wework_galaxy", True, "Coworking arrival."),
            (user_objects[2].id, "plc_cowork_wework_galaxy", "plc_cafe_blue_tokai_kora", 0.55, ["plc_cafe_blue_tokai_kora", "plc_gym_cult_indiranagar", "plc_home_rohan"], "plc_cafe_blue_tokai_kora", True, "Coffee break."),
            (user_objects[3].id, "plc_home_priya", "plc_gym_cult_koramangala", 0.74, ["plc_gym_cult_koramangala", "plc_cafe_aroma_hsr", "plc_office_ecospace"], "plc_gym_cult_koramangala", True, "Morning workout routine."),
            (user_objects[0].id, "plc_cafe_third_wave_indira", "plc_metro_indiranagar", 0.49, ["plc_metro_indiranagar", "plc_home_aarav", "plc_office_bagmane"], "plc_metro_indiranagar", True, "Evening transit."),
            (user_objects[1].id, "plc_book_blossom", "plc_cafe_starbucks_church", 0.61, ["plc_cafe_starbucks_church", "plc_home_maya", "plc_rest_truffles_kora"], "plc_cafe_starbucks_church", True, "Post-bookstore coffee."),
            (user_objects[2].id, "plc_gym_cult_indiranagar", "plc_rest_nagarjuna_res", 0.52, ["plc_rest_nagarjuna_res", "plc_home_rohan", "plc_cafe_third_wave_indira"], "plc_rest_nagarjuna_res", True, "Dinner prediction."),
            (user_objects[3].id, "plc_gym_cult_koramangala", "plc_cafe_aroma_hsr", 0.68, ["plc_cafe_aroma_hsr", "plc_office_ecospace", "plc_home_priya"], "plc_cafe_aroma_hsr", True, "Post-gym breakfast."),
            (user_objects[0].id, "plc_home_aarav", "plc_cafe_dyu_art", 0.42, ["plc_cafe_dyu_art", "plc_park_cubbon", "plc_rest_meghana_indira"], "plc_cafe_dyu_art", True, "Weekend cafe visit."),
            (user_objects[1].id, "plc_home_maya", "plc_park_lalbagh", 0.45, ["plc_park_lalbagh", "plc_mall_forum_kora", "plc_rest_truffles_kora"], "plc_park_lalbagh", True, "Weekend park stroll."),
            (user_objects[2].id, "plc_cafe_third_wave_indira", "plc_park_indiranagar_def", 0.39, ["plc_park_indiranagar_def", "plc_rest_toscano_ub", "plc_home_rohan"], "plc_park_indiranagar_def", True, "Park visit."),
            (user_objects[3].id, "plc_cafe_aroma_hsr", "plc_office_ecospace", 0.58, ["plc_office_ecospace", "plc_cafe_blue_tokai_kora", "plc_home_priya"], "plc_office_ecospace", True, "Tech park commute."),
            (user_objects[0].id, "plc_park_cubbon", "plc_rest_meghana_indira", 0.51, ["plc_rest_meghana_indira", "plc_home_aarav", "plc_cafe_dyu_art"], "plc_rest_meghana_indira", True, "Dinner recommendation."),
            (user_objects[1].id, "plc_park_lalbagh", "plc_mall_forum_kora", 0.44, ["plc_mall_forum_kora", "plc_rest_truffles_kora", "plc_home_maya"], "plc_mall_forum_kora", True, "Shopping afternoon."),
            (user_objects[2].id, "plc_park_indiranagar_def", "plc_rest_toscano_ub", 0.38, ["plc_rest_toscano_ub", "plc_home_rohan", "plc_cafe_third_wave_indira"], "plc_rest_toscano_ub", True, "UB City dinner."),
            (user_objects[3].id, "plc_office_ecospace", "plc_cafe_blue_tokai_kora", 0.47, ["plc_cafe_blue_tokai_kora", "plc_home_priya", "plc_gym_cult_koramangala"], "plc_cafe_blue_tokai_kora", True, "Evening coffee."),
            (user_objects[0].id, "plc_office_bagmane", "plc_rest_ctr_malleswaram", 0.22, ["plc_cafe_third_wave_indira", "plc_metro_indiranagar", "plc_home_aarav"], "plc_rest_ctr_malleswaram", False, "Went to CTR for dosa instead of cafe."),
        ]

        now_time = datetime.now(timezone.utc).replace(tzinfo=None)
        for u_id, in_p, top_p, prob, cands, act_p, is_corr, comm in pred_samples:
            latency = round(random.uniform(18.5, 45.2), 2)
            cands_payload = [
                {"rank": r + 1, "place_id": cid, "name": all_places_map[cid].name, "prob": round(prob / (r + 1), 3)}
                for r, cid in enumerate(cands)
            ]
            pred_log = PredictionLog(
                user_id=u_id,
                model_version="v2.0",
                model_name="Ensemble Ranker",
                ab_variant="production",
                input_place_id=in_p,
                predicted_places_json=json.dumps(cands_payload),
                top1_place_id=top_p,
                top1_prob=prob,
                actual_place_id=act_p,
                latency_ms=latency,
                created_at=now_time - timedelta(minutes=random.randint(10, 2000)),
            )
            db.add(pred_log)
            db.flush()

            fb = Feedback(
                prediction_id=pred_log.id,
                user_id=u_id,
                is_correct=is_corr,
                actual_place_id=act_p,
                comment=comm,
                created_at=pred_log.created_at + timedelta(seconds=random.randint(30, 180)),
            )
            db.add(fb)

        db.commit()
        print("  -> Seeded privacy consents, 6 model metrics benchmarks, and 20 prediction/feedback logs.")
        print("\n[SUCCESS] Local database seeding complete!")

    finally:
        db.close()


if __name__ == "__main__":
    seed_database()
