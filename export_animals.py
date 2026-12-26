#!/usr/bin/env python3
"""Export live available Castoff Pet Rescue animals from Shelterluv to animals.json.

Safe to run locally (reads SHELTERLUV_API_KEY from .env) or in GitHub Actions
(reads SHELTERLUV_API_KEY from repository secrets).

Hard rules enforced:
- Only animals with Status in {"Available In Shelter", "Available Foster"}
- Always excludes animals on the private DO_NOT_POST list (a repository secret, or .env
  locally). The list never goes in this public file. If it is missing, the export stops.
- Excludes Alpharetta foster dogs ("ALPHARETTA -") so CPRG application links match
- Always uses "Rehoming fee" (never "adoption fee"), zero em/en dashes, zero semicolons
- Uses real public Shelterluv CoverPhoto URLs (zero AI art)
"""
from __future__ import annotations

import json
import os
import re
import urllib.request
from datetime import date
from pathlib import Path

try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).resolve().parents[2] / ".env")
except Exception:
    pass

OUT_JSON = Path(__file__).resolve().parent / "site" / "animals.json"



def load_do_not_post() -> tuple[set[str], set[str]]:
    """Names and code numbers from the private list, e.g. "Name, CPRG-A-0000"."""
    names: set[str] = set()
    numbers: set[str] = set()
    for item in re.split(r"[,\n]", os.getenv("DO_NOT_POST", "")):
        item = item.strip().lower()
        if not item:
            continue
        code = re.fullmatch(r"(?:[a-z]+-a-)?(\d+)", item)
        if code:
            numbers.add(code.group(1))
        else:
            names.add(item)
    if not names or not numbers:
        raise SystemExit("DO_NOT_POST is missing or incomplete. Stopping so nothing private is published.")
    return names, numbers


def is_do_not_post(name: str, code: str, names: set[str], numbers: set[str]) -> bool:
    return name.strip().lower() in names or code.strip().rsplit("-", 1)[-1] in numbers


# Hand-crafted profiles for signature animals (only included when LIVE Available in Shelterluv)
CURATED_OVERRIDES = {
    "Adeline": {
        "tags": ["No other cats", "Litter box trained"],
        "blurb": "Adeline came to Castoff pregnant and raised her babies in foster care. Now it is her turn for a home. A volunteer filmed her enjoying head scratches and meowing.",
        "adopter_prompt": "A home without other cats for a mother cat ready for her own family.",
        "match_reason": "Adeline raised her babies in foster care and is ready for a home without other cats.",
        "miss_hint": "Adeline needs a home without other cats.",
    },
    "Sterling": {
        "fee": "Medical care covered for life by CPR",
        "tags": ["Only pet", "Potty breaks every few hrs", "Slow & steady"],
        "blurb": "Sweet 55-lb silvery-beige gentleman with Stage 2 kidney failure and crunchy knees. CPR pays for his medical care for life.",
        "adopter_prompt": "Retired couple in Blairsville who are home all day for regular potty breaks, have no other pets, and want a gentle, slow-paced leaner to spoil.",
        "match_reason": "Sterling takes life slow and steady, needs potty breaks every few hours for his kidneys, and wants to be your only pet. CPR covers his vet care for life!",
        "miss_hint": "Sterling needs frequent potty breaks, a calm pace, and an only-pet home (CPR covers his medical care for life).",
    },
    "Socko": {
        "tags": ["Adult-only", "Only pet", "Tall fence (6 ft+)"],
        "blurb": "Housetrained, great on a leash, cautious at first (warms up fastest to men), then an ear-kissing sweetheart. Can scale a 4-ft fence.",
        "adopter_prompt": "Patient, experienced adult with a 6-foot privacy fence, no kids or other pets, ready to earn trust slowly with a sensitive pit mix.",
        "match_reason": "Socko is housetrained and deeply loyal once he trusts you, and he needs a calm adult-only, only-pet home with a tall fence (he can hop a 4-footer!).",
        "miss_hint": "Socko needs an experienced adult-only, only-pet home with a tall fence because he can scale a 4-foot fence.",
    },
    "Izzy": {
        "tags": ["Adult-only", "Tall fence", "Treat-motivated"],
        "blurb": "Smart, energetic American Foxhound who starts shy, then gives you 'I would do crimes for treats' eyes. Olympic-level yard jumper.",
        "adopter_prompt": "Active adult household with a tall fenced yard and a fully stocked treat jar, looking for a clever, adventurous foxhound.",
        "match_reason": "Izzy is an energetic, treat-motivated American Foxhound who thrives in an adult-only home with a tall fence to match her athletic hops!",
        "miss_hint": "Izzy is a smart, adventurous foxhound who needs an adult-only home, lots of snacks, and a tall fence.",
    },
    "Dahlia": {
        "tags": ["Adult-only", "Only pet", "Athletic runner"],
        "blurb": "Fast legs, soft heart, and a signature goofy ear. Waiting over 1,000 days for her person.",
        "adopter_prompt": "Active adults with no other pets who love zoomies, morning walks, and a goofy-eared best friend who has waited over 1,000 days.",
        "match_reason": "Dahlia has fast legs, a soft heart, and a signature undecided ear. She is ready for an adult-only home as your one and only pet!",
        "miss_hint": "Dahlia is an athletic long-stay girl looking for an adult-only home as your only pet.",
    },
    "Bean": {
        "tags": ["Not a lap cat", "Big opinions", "Playful explorer"],
        "blurb": "Official CPR mascot. Explorer, troublemaker, and full-time supervisor who will follow you from room to room.",
        "adopter_prompt": "Cat lover who does not need a lap cat, wants a hilarious sidekick with strong opinions who will inspect every open drawer.",
        "match_reason": "Bean is not a lap cat, but he will follow you everywhere to supervise your life and keep you laughing every day!",
        "miss_hint": "Bean is our playful, opinionated explorer who skips the lap-cat routine in favor of supervising everything you do.",
    },
    "Cindy": {
        "tags": ["Adults-only", "Independent", "Hands-off"],
        "blurb": "Beautiful calico who is unsocialized and does not want to be held. Thrives in a calm, quiet home that respects her space.",
        "adopter_prompt": "Quiet adults-only home happy to share sunny windowsills with an independent calico who prefers her own space and never wants to be picked up.",
        "match_reason": "Being honest about temperament gets cats home! Cindy does not want to be held, and she will thrive in a calm adults-only home on her own terms.",
        "miss_hint": "Cindy is an independent, unsocialized calico who does not want to be held and needs a quiet adults-only home.",
    },
}


STORY_BLURBS = {
    "CPRG-A-508": "Banjo is a sleek black cat whose shelter profile describes him as relaxed and good with people and other cats.",
    "CPRG-A-467": "Boots is a shy gray-and-white cat looking for a calm home. He appreciates patience and a person who enjoys a cat’s quiet company.",
    "CPRG-A-255": "Cleo is a gentle girl who has been waiting at Castoff since May 2024 for a person of her own.",
    "CPRG-A-325": "Toby was rescued after taking shelter under a car dashboard. Shelter notes describe him as semi-socialized and easily scared, so he needs patience.",
    "CPRG-A-588": "Sunbeam is a shy cat looking for a patient person who will give him time to feel safe.",
    "CPRG-A-216": "Snowflake is a white cat looking for a quiet home where he can be the only cat.",
    "CPRG-A-405": "Buddy Boy loves fetch and swimming. He is house-trained and needs a structured, adult-only home with people ready to help him feel secure.",
    "CPRG-A-391": "Chester is the laid-back half of a bonded Great Pyrenees pair. He and his brother Cooper must be adopted together and need a tall, secure fence.",
    "CPRG-A-390": "Cooper is a watchful Great Pyrenees who is bonded with his brother Chester. They must be adopted together and need a tall, secure fence.",
    "CPRG-A-680": "River came to Castoff as a mother cat and raised her kittens. She is waiting for a home of her own.",
    "CPRG-A-381": "Rosie came to Castoff as a kitten and has spent her life at the rescue. She is waiting for a home of her own.",
    "CPRG-A-1081": "Puddles is a spunky torbie who has been living in foster care. Her memo lists her as good with children and other cats.",
    "CPRG-A-378": "Flower is semi-socialized and needs time to settle in. Her memo lists her as good with other cats and dogs.",
    "CPRG-A-985": "Annie is adventurous, affectionate and playful. Her kennel memo says she gets along with other cats.",
    "CPRG-A-1128": "Boo Boo is friendly and litter box trained. His kennel memo lists him as good with children, dogs and other cats.",
    "CPRG-A-1145": "Cheddar Dills is friendly, gentle and affectionate, with plenty of playful energy. His memo says he gets along with cats, dogs and children.",
    "CPRG-A-1146": "Cheeto Dills is adventurous, affectionate and gentle. His memo says he gets along with cats, dogs and children.",
    "CPRG-A-1147": "Daisy Dills is affectionate, friendly and huggable. Her memo says she gets along with cats, dogs and children.",
    "CPRG-A-1182": "Eeyore is a friendly, gentle and playful tabby. Her memo says she gets along with other cats.",
    "CPRG-A-737": "Emmy is an affectionate, gentle tabby who enjoys attention.",
    "CPRG-A-259": "Edwina likes to watch from a perch and get to know people on her own timeline. She is looking for a patient home.",
    "CPRG-A-387": "George is a quiet, easygoing tuxedo cat who enjoys sharing a room without demanding constant attention.",
    "CPRG-A-1061": "Hitch loves playing and snuggling, and enjoys sharing snacks. His memo says he is bonded with his brother MoonPie and is good with dogs.",
    "CPRG-A-1077": "MoonPie loves playing with his brother Hitch and curling up in a lap. His memo says the brothers are bonded and grew up around other cats and a dog.",
    "CPRG-A-967": "Jade has been enjoying foster care. Her foster reports that she has come out of her shell and now lets people hold and pet her.",
    "CPRG-A-1084": "Jelly is a sleek black cat who is litter box trained and good with other cats, according to her kennel memo.",
    "CPRG-A-982": "Lewis is adventurous, affectionate and friendly. His memo says he likes being picked up and gets along with other cats.",
    "CPRG-A-965": "Livy has been living in foster care. Her memo lists her as good with children, dogs and other cats.",
    "CPRG-A-1129": "Lola is a gentle, quiet tortoiseshell who enjoys having her own space. Her memo says she gets along with other cats.",
    "CPRG-A-884": "Nona is playful, curious and likes being near her people. Her memo says she does well with children and can be selective about other cats.",
    "CPRG-A-818": "Penny is a mature black cat looking for a peaceful home. Her kennel memo says she is good with other cats.",
    "CPRG-A-1083": "Puddin’ is a sleek black cat whose kennel memo says she is litter box trained and good with other cats.",
    "CPRG-A-736": "Stella is a gentle black-and-white cat who is bonded with Lola. Her kennel memo asks that they stay together.",
    "CPRG-A-1160": "Texaco is an adventurous, affectionate orange-and-white cat. His memo says he gets along with other cats.",
    "CPRG-A-1275": "Bandit is a White Shepherd who has been finding shelter life overwhelming. His memo asks for a foster or adoptive home.",
    "CPRG-A-1192": "Boyd is a happy, playful and energetic dog who greets new people like friends.",
    "CPRG-A-1093": "Cricket is an affectionate, energetic and playful coonhound with a gentle disposition.",
    "CPRG-A-1212": "Ginger is a laid-back, affectionate dog who enjoys lounging near people.",
    "CPRG-A-1250": "Jaxy is an affectionate dog who loves being close to his people and curling up with them.",
    "CPRG-A-1220": "Padre Reginald, or Reg for short, is a friendly, affectionate and smart dog waiting for a family.",
    "CPRG-A-1191": "Raylan, also called Ray-Ray, is an active, playful and smart Border Collie mix.",
    "CPRG-A-1202": "Sadie Rose is a sweet dog looking for a medical foster or adopter. Ask the shelter about her care needs."
}

def clean_display_name(name: str) -> str:
    """Strip Shelterluv record suffixes like 'was ...', 'aka ...', '(Mom)' for clean game cards."""
    name = re.sub(r"\s*\([^)]*\)", "", name)
    name = re.sub(r"\s+\b(?:was|aka|a\.k\.a\.|fka|formerly)\b.*$", "", name, flags=re.I)
    return re.sub(r"\s+", " ", name).strip()


def sanitize_copy(text: str) -> str:
    text = text.replace("\u2014", ", ").replace("\u2013", "-").replace(";", ",")
    text = re.sub(r"\badoption fee(s)?\b", r"rehoming fee\1", text, flags=re.I)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def format_age(months: int | None) -> str:
    if not months or months <= 0:
        return "Young"
    if months < 12:
        return f"{months} mo"
    yrs = months // 12
    return f"{yrs} yr" if yrs == 1 else f"{yrs} yrs"


def fetch_publishable(api_key: str) -> list[dict]:
    all_animals = []
    offset = 0
    while True:
        url = f"https://www.shelterluv.com/api/v1/animals?status_type=publishable&limit=100&offset={offset}"
        req = urllib.request.Request(url, headers={"X-API-Key": api_key})
        with urllib.request.urlopen(req, timeout=25) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        batch = data.get("animals", [])
        all_animals.extend(batch)
        if not data.get("has_more") or not batch:
            break
        offset += len(batch)
    return all_animals


def build_auto_profile(name: str, species: str, age_str: str, attrs: list[str], sex: str) -> dict | None:
    attr_set = {a.lower() for a in attrs}
    pronoun = "he" if (sex or "").lower() == "male" else "she"
    poss = "his" if pronoun == "he" else "her"

    tags: list[str] = []
    prompt_parts: list[str] = []
    reason_parts: list[str] = []

    if any("adult-only" in a for a in attr_set):
        tags.append("Adult-only")
        prompt_parts.append("a calm adults-only home")
        reason_parts.append("prefers an adult-only home")
    elif any("good with kids" in a for a in attr_set):
        tags.append("Kid-friendly")
        prompt_parts.append("a family with kids")
        reason_parts.append("is listed as good with kids")

    if any("single dog" in a for a in attr_set):
        tags.append("Only dog")
        prompt_parts.append("no other dogs in the house")
        reason_parts.append("wants to be your only dog")
    elif any("good with dogs" in a for a in attr_set):
        tags.append("Dog-friendly")
        prompt_parts.append("a friendly resident dog already at home")
        reason_parts.append("does well with other dogs")

    if any("not good with cats" in a for a in attr_set):
        tags.append("No cats")
        prompt_parts.append("a cat-free home")
        reason_parts.append("needs a cat-free home")
    elif any("good with cats" in a for a in attr_set):
        tags.append("Cat-friendly")
        prompt_parts.append("resident cats already at home")
        reason_parts.append("is good with cats")

    if any("housetrained" in a for a in attr_set):
        tags.append("Housetrained")
        reason_parts.append("is already housetrained")
    if any("car" in a for a in attr_set):
        tags.append("Loves car rides")
        prompt_parts.append("plenty of North Georgia road trips")
        reason_parts.append("loves riding in the car")
    if any("leash" in a for a in attr_set):
        tags.append("Great on leash")
        reason_parts.append("walks well on a leash")
    if any("bonded" in a for a in attr_set):
        tags.append("Bonded pair")
        prompt_parts.append("room for a bonded best-friend pair")
        reason_parts.append("is part of a bonded pair")
    if any("pets for patriots" in a for a in attr_set):
        tags.append("Pets for Patriots")
        prompt_parts.append("a military veteran household")
        reason_parts.append("is Pets for Patriots eligible")
    if any("litter box" in a for a in attr_set) and species == "cat":
        tags.append("Litter box trained")

    # Require at least 2 distinct real Shelterluv traits so the round is genuinely playable
    if len(tags) < 2 or not prompt_parts:
        return None

    tags = tags[:3]
    sp_word = "dog" if species == "dog" else "cat"
    age_adj = age_str.replace(" yrs", "-year-old").replace(" yr", "-year-old").replace(" mo", "-month-old")
    if len(prompt_parts) == 1:
        needs_str = prompt_parts[0]
    else:
        needs_str = ", ".join(prompt_parts[:-1]) + " and " + prompt_parts[-1]
    prompt = f"North Georgia adopter looking for a {age_adj} {sp_word} who fits {needs_str}."
    reason = f"{name} " + " and ".join(reason_parts[:2]) + "!"
    blurb = f"{age_str} {sp_word} available at Castoff Pet Rescue. Key traits: {', '.join(tags)}."
    hint = f"Check {name}'s tags ({', '.join(tags)}) to spot {poss} ideal match."

    return {
        "tags": tags,
        "blurb": sanitize_copy(blurb),
        "adopter_prompt": sanitize_copy(prompt),
        "match_reason": sanitize_copy(reason),
        "miss_hint": sanitize_copy(hint),
    }


def main() -> None:
    api_key = os.getenv("SHELTERLUV_API_KEY", "").strip()
    if not api_key:
        raise SystemExit("SHELTERLUV_API_KEY is not set.")

    dnp_names, dnp_numbers = load_do_not_post()
    raw_animals = fetch_publishable(api_key)
    exported: list[dict] = []

    for a in raw_animals:
        status = (a.get("Status") or "").strip()
        if status not in ("Available In Shelter", "Available Foster"):
            continue
        raw_name = (a.get("Name") or "").strip()
        code = (a.get("ID") or "").strip()
        if not raw_name or is_do_not_post(raw_name, code, dnp_names, dnp_numbers):
            continue
        if "alpharetta" in raw_name.lower():
            continue
        name = clean_display_name(raw_name)
        if not name or is_do_not_post(name, code, dnp_names, dnp_numbers):
            continue
        sp_raw = (a.get("Type") or "").strip().lower()
        if sp_raw not in ("dog", "cat"):
            continue
        photo = (a.get("CoverPhoto") or "").strip()
        if not photo or not photo.startswith("http"):
            continue

        age_str = format_age(a.get("Age"))
        attrs = [x.get("AttributeName", "") for x in (a.get("Attributes") or []) if x.get("AttributeName")]
        fee_price = a.get("AdoptionFeeGroup", {}).get("Price") if isinstance(a.get("AdoptionFeeGroup"), dict) else None
        fee_str = f"Rehoming fee: ${int(fee_price)}" if fee_price else "Ask us about rehoming details"

        if name in CURATED_OVERRIDES:
            ov = CURATED_OVERRIDES[name]
            profile = {
                "tags": ov["tags"],
                "blurb": sanitize_copy(ov["blurb"]),
                "adopter_prompt": sanitize_copy(ov["adopter_prompt"]),
                "match_reason": sanitize_copy(ov["match_reason"]),
                "miss_hint": sanitize_copy(ov["miss_hint"]),
            }
            if "fee" in ov:
                fee_str = ov["fee"]
        else:
            profile = build_auto_profile(name, sp_raw, age_str, attrs, a.get("Sex", ""))
            if not profile:
                continue

        if a.get("ID") in STORY_BLURBS:
            profile["blurb"] = STORY_BLURBS[a["ID"]]

        exported.append({
            "id": f"CPRG-A-{code}" if code.isdigit() else code,
            "name": name,
            "species": sp_raw,
            "age": age_str,
            "status": status,
            "photo": photo,
            "fee": sanitize_copy(fee_str),
            "curated": name in CURATED_OVERRIDES,
            **profile,
        })

    # Put curated animals first, then sort rest cleanly by species & name
    exported.sort(key=lambda x: (not x["curated"], x["species"], x["name"]))
    dogs = sum(1 for x in exported if x["species"] == "dog")
    cats = sum(1 for x in exported if x["species"] == "cat")

    payload = {
        "updated_at": date.today().isoformat(),
        "source": "Shelterluv live API (CPRG)",
        "counts": {"total": len(exported), "dogs": dogs, "cats": cats},
        "animals": exported,
    }
    OUT_JSON.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Exported {len(exported)} live available pets ({dogs} dogs, {cats} cats) -> {OUT_JSON}")


if __name__ == "__main__":
    main()
