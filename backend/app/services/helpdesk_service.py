"""Farmer Help Desk domain logic, verified KVK Hulkoti directory, and specialist matching."""

from __future__ import annotations

from typing import Any

KVK_HULKOTI_INSTITUTION: dict[str, Any] = {
    "id": "kvk_hulkoti",
    "name_en": "Krishi Vigyan Kendra (KVK), Hulkoti",
    "name_kn": "ಕೃಷಿ ವಿಜ್ಞಾನ ಕೇಂದ್ರ (KVK), ಹುಲಕೋಟಿ",
    "is_primary": True,
    "address": "Hulkoti, Gadag Taluk & District, Karnataka 582205",
    "phone": "+91 9480552339",
    "email": "kvkhulkoti@gmail.com",
    "lat": 15.4246,
    "lng": 75.5349,
    "google_maps_url": "https://www.google.com/maps/search/?api=1&query=Krishi+Vigyan+Kendra+Hulkoti+Gadag+Karnataka",
    "official_website": "https://gadag.kvk4.in/",
    "directory_reference": "ICAR Telephone Directory 2026 (verify before production release)",
    "directory_url": "https://icar.gov.in/sites/default/files/Circulars/ICAR-Telephone-Directory-2026_0.pdf",
    "office_timings": "Mon–Sat, 10:00 AM – 5:00 PM (excluding 2nd Saturday & public holidays; confirm by phone)",
    "whatsapp_supported": False,
    "callback_integrated": False,
    "appointment_booking_supported": False,
    "services": [
        "Soil & Irrigation Water Testing Advisory",
        "Bengal Gram Pest & Disease Diagnosis",
        "Frontline Demonstrations & Wilt-Resistant Seed Guidance",
        "Bio-fertilizer & Trichoderma Seed Treatment Training",
    ],
}

NEARBY_INSTITUTIONS: list[dict[str, Any]] = [
    KVK_HULKOTI_INSTITUTION,
    {
        "id": "ars_konnur",
        "name_en": "Agricultural Research Station (ARS), Konnur (UAS Dharwad)",
        "name_kn": "ಕೃಷಿ ಸಂಶೋಧನಾ ಕೇಂದ್ರ, ಕೊಣ್ಣೂರು (UAS ಧಾರವಾಡ)",
        "is_primary": False,
        "address": "Konnur, Nargund Taluk, Gadag District, Karnataka",
        "phone": None,
        "email": None,
        "google_maps_url": "https://www.google.com/maps/search/?api=1&query=Agricultural+Research+Station+Konnur+Gadag",
        "official_website": "https://uasd.edu/",
        "services": [
            "Zone 3 Bengal Gram Agronomy & Variety Trials",
            "Malaprabha Command Saline/Sodic Soil Reclamation",
        ],
    },
    {
        "id": "ksda_rsk_gadag",
        "name_en": "Karnataka Dept. of Agriculture — Raitha Samparka Kendras (RSK) & Soil Lab, Gadag",
        "name_kn": "ಕರ್ನಾಟಕ ಕೃಷಿ ಇಲಾಖೆ — ರೈತ ಸಂಪರ್ಕ ಕೇಂದ್ರಗಳು (RSK), ಗದಗ",
        "is_primary": False,
        "address": "Gadag, Rona, Nargund, Shirahatti, Mundaragi, Gajendragad, Lakshmeshwar",
        "phone": None,
        "email": None,
        "google_maps_url": "https://www.google.com/maps/search/?api=1&query=Raitha+Samparka+Kendra+Gadag+Karnataka",
        "official_website": "https://raitamitra.karnataka.gov.in/",
        "services": [
            "Soil Health Card Sample Collection",
            "Certified Seed & Bio-input Distribution (check local RSK availability)",
            "Karnataka Agricultural Schemes & Crop Insurance",
        ],
    },
]

HELP_CATEGORIES: list[dict[str, Any]] = [
    {
        "id": "soil",
        "title_en": "Soil-Related Assistance",
        "title_kn": "ಮಣ್ಣು ಸಂಬಂಧಿತ ಸಹಾಯ",
        "specialist_role": "Soil Scientist / Soil Fertility Specialist",
        "subtopics": [
            "Soil testing",
            "Soil Health Card interpretation",
            "Nutrient deficiencies",
            "Soil fertility improvement",
            "Soil pH management",
            "Salinity and alkalinity",
            "Organic carbon improvement",
            "Fertilizer recommendations",
            "Soil sample collection",
            "Soil moisture conservation",
        ],
        "linked_module": "/app/soil-test",
    },
    {
        "id": "seeds",
        "title_en": "Seeds & Crop Varieties",
        "title_kn": "ಬೀಜ ಮತ್ತು ಬೆಳೆ ತಳಿಗಳು",
        "specialist_role": "Seed Technology Specialist",
        "subtopics": [
            "Suitable Bengal gram varieties (JG-11, JAKI-9218, Super Annigeri-1, JG-14, Kabuli Kripa)",
            "Certified seed guidance",
            "Seed selection",
            "Seed quality",
            "Seed treatment",
            "Germination problems",
            "Sowing time",
            "Seed requirements",
            "Drought-tolerant varieties",
            "Disease-resistant varieties",
        ],
        "note": "Seed stock/availability is not fabricated; confirm local availability with KVK Hulkoti or your taluk RSK.",
    },
    {
        "id": "pest_disease",
        "title_en": "Pest & Disease Management",
        "title_kn": "ಕೀಟ ಮತ್ತು ರೋಗ ನಿರ್ವಹಣೆ",
        "specialist_role": "Plant Pathologist / Entomologist",
        "subtopics": [
            "Pod borer",
            "Cutworm",
            "Aphids",
            "Fusarium wilt",
            "Dry root rot",
            "Ascochyta blight",
            "Yellowing of leaves",
            "Root damage",
            "Unknown crop diseases",
            "Other insect attacks",
        ],
        "linked_module": "/app/disease",
    },
    {
        "id": "organic",
        "title_en": "Organic Farming",
        "title_kn": "ಸಾವಯವ ಕೃಷಿ",
        "specialist_role": "Organic Farming Specialist",
        "subtopics": [
            "Organic manure",
            "Vermicompost",
            "Farmyard manure",
            "Biofertilizers (Rhizobium, PSB, Trichoderma)",
            "Biological pest management",
            "Natural farming practices",
            "Organic nutrient management",
            "Compost preparation guidance",
        ],
    },
    {
        "id": "regenerative",
        "title_en": "Regenerative Farming",
        "title_kn": "ಪುನರುತ್ಪಾದಕ ಕೃಷಿ",
        "specialist_role": "Sustainable Agriculture Specialist",
        "subtopics": [
            "Crop rotation",
            "Soil restoration",
            "Cover cropping",
            "Residue management",
            "Carbon improvement",
            "Reduced soil disturbance",
            "Water conservation",
            "Biodiversity improvement",
            "Sustainable farming practices",
        ],
    },
    {
        "id": "other_advisories",
        "title_en": "Other Agricultural Advisories",
        "title_kn": "ಇತರೆ ಕೃಷಿ ಸಲಹೆಗಳು",
        "specialist_role": "Agronomist / Agricultural Engineer / Extension Officer",
        "subtopics": [
            "Irrigation management",
            "Rainfed cultivation",
            "Weather-related crop protection",
            "Drought management",
            "Sowing and harvesting",
            "Farm machinery",
            "Post-harvest management",
            "Storage techniques",
            "Agricultural government schemes",
            "Market-related assistance",
            "Agricultural training programmes",
            "KVK demonstrations and workshops",
        ],
    },
]


def recommend_specialist(category_id: str, subtopic: str) -> dict[str, Any]:
    """Deterministically match the right agricultural specialist & verified institution."""
    sub = subtopic.lower()
    if category_id == "soil":
        role = (
            "Soil Fertility Specialist"
            if any(k in sub for k in ("deficien", "fertilizer", "fertility"))
            else "Soil Scientist"
        )
        inst = KVK_HULKOTI_INSTITUTION
    elif category_id == "seeds":
        role = "Seed Technology Specialist"
        inst = KVK_HULKOTI_INSTITUTION
    elif category_id == "pest_disease":
        role = (
            "Entomologist"
            if any(k in sub for k in ("borer", "cutworm", "aphid", "insect"))
            else "Plant Pathologist"
        )
        inst = KVK_HULKOTI_INSTITUTION
    elif category_id == "organic":
        role = "Organic Farming Specialist"
        inst = KVK_HULKOTI_INSTITUTION
    elif category_id == "regenerative":
        role = "Sustainable Agriculture Specialist"
        inst = KVK_HULKOTI_INSTITUTION
    else:
        if any(k in sub for k in ("irrigation", "machinery")):
            role = "Agricultural Engineer"
        elif any(k in sub for k in ("scheme", "market", "training", "workshop")):
            role = "Agricultural Extension Officer"
        else:
            role = "Agronomist"
        inst = KVK_HULKOTI_INSTITUTION

    return {
        "specialist_role": role,
        "institution_id": inst["id"],
        "institution_name": inst["name_en"],
        "institution_phone": inst["phone"],
        "institution_email": inst["email"],
        "note": "Institutional contact provided; individual specialist assignment is confirmed upon institutional review.",
    }
