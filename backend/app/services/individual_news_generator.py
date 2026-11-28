from __future__ import annotations

import json
from typing import Any
import httpx

from app.core.config import get_settings

# Exact 56 student names provided (no phone numbers, no team groupings)
STUDENT_DIRECTORY_NAMES: list[str] = [
    "Mahesha Gouda Patil",
    "Madhusudan",
    "Ananya R Sugandhi",
    "Bhavana Sutagatti",
    "Bibiayesha A Mulla",
    "Rahul Aspi",
    "Naveen Kitageri",
    "Sadiya Kittur",
    "Chaitra Navalgund",
    "Divya Khushtagi",
    "Geeta Nandeppanavar",
    "Sindhu Patil",
    "M. Sohil",
    "Supriya D Mishrikoti",
    "Iranna B Kumbar",
    "Mamidi Sharath Kumar",
    "Arfaa Mulla",
    "Eshwar Nandanalli",
    "Gayatri Joshi",
    "Misba G Pallan",
    "Mohammed Kaif Bidari",
    "Mohammed Rezwan Kotwal",
    "Bibi Khuteja Zara",
    "Sindhu Havanagi",
    "Shreya Patil",
    "Pranali P Pujari",
    "Rakesh S Karikatti",
    "Rakshita B B",
    "Amrut Bilagi",
    "Vinayak Kittur",
    "Vinayak Kumbar",
    "Riya V Navade",
    "Sabahat J Neelgar",
    "Sahana Marigoudra",
    "Shifa Anjum",
    "Shifa M Balambed",
    "Shridhar Kusugal",
    "Aditya Jardar",
    "Akshata S Byahatti",
    "Girish G S",
    "Govind Kumar",
    "Shrihari S",
    "Suman G Palled",
    "Jude Daniel",
    "Santosh",
    "Saniya",
    "Ummesadiqa Mulla",
    "Vikrama Gidihal",
    "Manoj Hanchinamani",
    "Vinuta Doddamani",
    "Karthik",
    "M Vidya",
    "Shreya Madiwalar",
    "Namitaz",
    "Ziyakausar Tamboli",
    "Vasanta Mathad",
]

DEPARTMENTS = [
    "Breaking News",
    "Investigation",
    "Sports",
    "Entertainment",
    "Special Reports",
    "Technology News",
    "Campus News",
    "Newsroom Debate",
    "Exclusive Interview",
    "Friendship Weather",
]

DEPARTMENT_TO_CORE_CODE = {
    "Breaking News": ("breaking_news", "breaking-news", "urgent_bulletin"),
    "Investigation": ("investigation", "investigation", "investigative_special"),
    "Sports": ("sports", "sports", "sports_highlight"),
    "Entertainment": ("entertainment", "entertainment", "velvet_carpet"),
    "Special Reports": ("special_reports", "special-reports", "documentary_report"),
    "Technology News": ("special_reports", "special-reports", "tech_bulletin"),
    "Campus News": ("breaking_news", "breaking-news", "campus_dispatch"),
    "Newsroom Debate": ("debate", "debate", "panel_debate"),
    "Exclusive Interview": ("entertainment", "entertainment", "exclusive_sitdown"),
    "Friendship Weather": ("weather", "weather", "doppler_forecast"),
}

# 56 genuinely distinct, harmless fictional comedic scenarios — zero template cloning!
# Tuple: (department, programme_format, headline_template, secondary, location, prop_event, comedic_angle, verdict)
UNIQUE_SCENARIOS: list[tuple[str, str, str, str, str, str, str, str]] = [
    ("Breaking News", "Urgent Bulletin", "{name} Declares 7-Minute Nap an Official Recovery Ritual",
     "Alarms stood no chance as snooze button hit four consecutive records.", "Main Hostel Corridor",
     "set seven backup alarms labeled 'Final Boss' and silenced every single one in alphabetical order",
     "sleep-schedule diplomacy", "Certified Grandmaster of the Five-More-Minutes Doctrine."),
    ("Investigation", "Investigative Dossier", "CASE FILE: {name} and the Unexplained Disappearance of the Pen Cap",
     "Four desks searched; zero plastic caps recovered at press time.", "Lecture Hall B",
     "borrowed a ballpoint pen for thirty seconds and returned it with a completely different color cap",
     "stationery forensics", "Ordered to provide a tiny ceremonial cushion for all borrowed pens."),
    ("Sports", "Championship Desk", "{name} Clocks Personal Best in Speed-Walking When Free Samosas Are Announced",
     "Unofficial hallway split times stunned nearby onlookers.", "Campus Canteen Plaza",
     "covered forty meters of staircase in four seconds upon hearing the word 'catering'",
     "snack-sprint athletics", "Awarded the Golden Chutney Baton for aerodynamic hallway cornering."),
    ("Entertainment", "Velvet Carpet Exclusive", "{name} Hosts Unscheduled Critics' Roundtable on Canteen Chai Temperature",
     "Tea-cup ratings now carry a strict five-spoon scale.", "North Tea Stall",
     "delivered a ninety-second culinary monologue evaluating steam curl and cardamom balance before the first sip",
     "beverage criticism", "Appointed Chief Sommelier of Afternoon Tea Breaks."),
    ("Technology News", "Tech Desk Dispatch", "{name} Opens 84 Browser Tabs and Refuses to Close a Single One",
     "Laptop cooling fan reportedly achieved minor lift-off.", "Computer Lab 2",
     "insisted every single tab from three weeks ago was 'mission-critical reference material'",
     "browser-tab hoarding", "Issued an honorary RAM Expansion Medal for bravery under thermal load."),
    ("Campus News", "Campus Dispatch", "{name} Claims Front-Row Seat Using Only a Lonely Water Bottle",
     "Seat reservation diplomacy sparks lively bench debate.", "Auditorium Row 1",
     "placed a steel flask on a chair forty minutes early and vanished to inspect the notice board",
     "bench-claiming etiquette", "Recognized as Ambassador Plenipotentiary of Strategic Hydration."),
    ("Newsroom Debate", "Prime-Time Panel", "THE BIG QUESTION: Should {name} Be Allowed to Pick the Group Movie Anymore?",
     "Three-hour trailer browsing session triggers parliamentary inquiry.", "Student Lounge",
     "spent forty-two minutes reading plot summaries aloud before suggesting everyone rewatch a comedy from 2012",
     "streaming-menu indecisiveness", "Restricted to a two-minute veto window on Friday movie nights."),
    ("Exclusive Interview", "One-on-One Sitdown", "EXCLUSIVE: {name} Explains Why 'On My Way' Means Still Looking for Socks",
     "Candid sit-down unpacks the philosophy of optimistic time estimates.", "Studio A Sit-Down",
     "texted 'just turning the corner' while actively Ironing a shirt",
     "linguistic time dilation", "Granted a complimentary pocket sundial calibrated to reality."),
    ("Friendship Weather", "Doppler Advisory", "WEATHER ALERT: High Pressure Excuse Front Forming Around {name}'s Umbrella",
     "Drizzle probability low; dramatic raincoat preparedness at 99%.", "Main Gate Bus Stop",
     "carried a giant golf umbrella on a cloudless afternoon 'just in case the sky changes its mind'",
     "microclimate paranoia", "Designated Official Meteorologist of Unexpected Sunny Days."),
    ("Special Reports", "Special Documentary", "SPECIAL REPORT: Inside {name}'s Legendary Two-Page Notebook Margin Doodles",
     "Art historians marvel at geometric spirals drawn during statistics.", "Central Library Table 6",
     "filled the left margin of a single sheet with an intricate labyrinth while claiming full focus",
     "margin architecture", "Inducted into the Hall of Bic-Pen Cartographers."),
    ("Breaking News", "Urgent Bulletin", "{name} Accidentally Replies 'You Too' When Waiter Says Enjoy Your Meal",
     "Table goes silent for three full seconds of polite reflection.", "Corner Cafe",
     "thanked the server enthusiastically and wished them enjoyment on their own hypothetical lunch",
     "courtesy autopilot", "Cleared of all awkwardness under the Universal Politeness Act."),
    ("Investigation", "Investigative Dossier", "UNSOLVED MYSTERY: Why {name}'s Phone Battery Always Hovers at Exactly 4 Percent",
     "Charger sightings remain scarce; power-saving mode permanently engaged.", "Seminar Room 3",
     "borrowed a power bank at 11 AM and returned it while their own phone remained at 4%",
     "low-battery brinkmanship", "Awarded the Iron Nerve Citation for fearless 4% navigation."),
    ("Sports", "Championship Desk", "{name} Wins Gold in Synchronized Backpack Zipping Before the Bell",
     "Textbook packing speed breaks department record.", "Classroom 104",
     "folded a charger, stuffed three notebooks, and slung a backpack onto one shoulder in 1.8 seconds flat",
     "dismissal-bell reflexes", "Crowned Undisputed Champion of the 4:59 PM Pack-Up."),
    ("Entertainment", "Awards Night Satire", "{name} Nominated for Best Dramatic Pause Before Saying 'Actually Never Mind'",
     "Suspence builds as group chat watches typing indicator for four minutes.", "Digital Group Chat",
     "typed continuously for three minutes only to post a single thumbs-up emoji",
     "typing-bubble suspense", "Honored with the Lifetime Achievement Trophy in Digital Cliffhangers."),
    ("Technology News", "Tech Desk Dispatch", "{name} Fixes Projector Simply by Turning the Cable Slightly to the Left",
     "IT onlookers applaud thirty-second hardware whisperer.", "Projector Podium",
     "walked up after ten minutes of troubleshooting and nudged an HDMI plug two millimeters",
     "percussive tech support", "Elevated to Honorary Grand Wizard of Loose Cables."),
    ("Campus News", "Campus Dispatch", "{name} Turns Routine Xerox Run Into a Forty-Minute Social Tour",
     "Single photocopy returns accompanied by three campus updates.", "Reprographics Kiosk",
     "left for two stapled handouts and returned knowing everyone's lunch menu and festival schedule",
     "corridor networking", "Named Chief Correspondent of Hallway Updates."),
    ("Newsroom Debate", "Prime-Time Panel", "PANEL CLASH: Is {name}'s 'Quick Five-Minute Call' Ever Under Half an Hour?",
     "Stopwatch analysts examine historical phone-booth evidence.", "Courtyard Steps",
     "stepped outside for 'two seconds' and paced forty laps around the courtyard fountain",
     "verbal marathon stamina", "Issued a formal twenty-minute halftime whistle."),
    ("Exclusive Interview", "One-on-One Sitdown", "UP CLOSE: {name} Reveals Secret Behind Carrying Three Pens That All Write Differently",
     "Blue, black, and glittery teal serve distinct emotional purposes.", "Studio Desk",
     "rejected a perfectly working spare pen because 'its ink thickness ruins my Monday energy'",
     "calligraphy superstitions", "Granted full sovereignty over their personal pencil pouch."),
    ("Friendship Weather", "Doppler Advisory", "FORECAST: 95% Chance of Sudden Nap Clouds Rolling Over {name}'s Afternoon",
     "Post-lunch drowsiness index peaks between 2:00 and 2:45 PM.", "Reading Room Sofa",
     "opened a textbook upside down for dramatic effect and blinked in slow motion for twelve minutes",
     "post-biryani meteorology", "Advised to keep emergency espresso within arm's reach."),
    ("Special Reports", "Special Documentary", "CHRONICLE: How {name} Organized an Entire Trip Itinerary Down to Snack Stops",
     "Color-coded spreadsheet includes contingency chai breaks.", "Planning Desk",
     "created a twelve-tab sheet assigning playlist DJs, window seats, and emergency biscuit reserves",
     "hyper-organized logistics", "Appointed Supreme Logistics Marshal of Weekend Outings."),
    ("Breaking News", "Urgent Bulletin", "{name} Waves Back Enthusiastically at Someone Waving Behind Them",
     "Swift hair-adjustment maneuver saves dignity in record time.", "Quadrangle Lawn",
     "converted a full-arm greeting smoothly into checking the wind direction",
     "pedestrian recovery", "Awarded a 10.0 from the Artistic Gymnastics Recovery Jury."),
    ("Investigation", "Investigative Dossier", "DOSSIER: {name} Suspect in Mystery of Who Changed the Group Photo Three Times",
     "Each new icon features a slightly zoomed-in screenshot of a cat.", "Group Chat Archive",
     "swapped the chat icon at midnight without leaving a single explanatory message",
     "group-icon mischief", "Sentenced to keeping one dignified picture for seven whole days."),
    ("Sports", "Championship Desk", "{name} Dominates Competitive Chair-Spinning During Lab Break",
     "Rotational velocity sparks mild envy from stationery swivel chairs.", "Robotics Bay",
     "executed three flawless 360-degree spins without spilling a drop of iced lemon tea",
     "swivel-chair athletics", "Presented with the Centrifugal Grace Ribbon."),
    ("Entertainment", "Velvet Carpet Exclusive", "{name} Delivers Oscar-Worthy Acceptance Speech After Finding Lost Earbud",
     "Left couch cushion thanked for 'unwavering support'.", "Common Room",
     "thanked the sofa springs, flashlight app, and loyal friends after a twenty-minute hunt",
     "dramatic triumph", "Booked for next semester's Lost-and-Found Gala."),
    ("Technology News", "Tech Desk Dispatch", "{name} Renames Final Project Folder 'Final_Final_Actual_v9_UseThis'",
     "Version-control purists quietly weep in the server corner.", "Project Lab",
     "saved four identical ZIP files distinguished only by the number of exclamation marks",
     "creative file naming", "Provided a complimentary Git cheat-sheet wrapped in gold foil."),
    ("Campus News", "Campus Dispatch", "{name} Discovers Shortcut That Adds Six Extra Minutes to the Walk",
     "'Scenic detour' passes three shade trees and a bakery.", "East Campus Path",
     "promised a two-minute shortcut through the gardens and arrived slightly behind the main crowd",
     "scenic navigation", "Named Official Tour Guide of Unhurried Arrivals."),
    ("Newsroom Debate", "Prime-Time Panel", "CROSSFIRE: Should {name} Be Permitted to Say 'Wait, Start Over' Ten Minutes Into a Story?",
     "Narrative continuity committee weighs patience vs. plot twists.", "Canteen Bench 4",
     "paused a friend's entire story to clarify what color shirt someone wore three years ago",
     "footnote obsession", "Limited to two mid-story clarification timeouts per lunch."),
    ("Exclusive Interview", "One-on-One Sitdown", "INSIGHT: {name} Explains Art of Looking Busy While Actually Choosing Lunch",
     "Furrowed brow while scrolling menus fools three professors.", "Newsroom Sofa",
     "stared intensely at a food delivery screen as though decoding nuclear physics",
     "academic camouflage", "Certified Master of Strategic Eyebrow Furrowing."),
    ("Friendship Weather", "Doppler Advisory", "ADVISORY: Sudden Gusts of Unsolicited Trivia Expected Near {name}",
     "Random facts about octopuses and 1990s cricket forecast all evening.", "Library Porch",
     "dropped four astonishing facts about honeybees in the middle of checking exam timetables",
     "trivia fronts", "Cleared for continuous broadcasting of fun-fact showers."),
    ("Special Reports", "Special Documentary", "SPECIAL REPORT: The Rise of {name}'s Legendary Emergency Candy Stash",
     "Mint drops and chocolate squares rescue countless late afternoon labs.", "Backpack Front Pocket",
     "produced five distinct flavors of lozenges during a sluggish 4 PM lecture",
     "pocket-pantry heroics", "Decorated with the Order of the Sweet Tooth."),
    ("Breaking News", "Urgent Bulletin", "{name} Audibly Whispers 'Watch This' Right Before Dropping Their Pencil Case",
     "Forty-two gel pens scatter in synchronized slow motion.", "Drawing Studio",
     "attempted a one-handed desk catch that defied gravity for half a second before surrendering",
     "hubris in motion", "Issued a magnetic desk mat for future confidence tricks."),
    ("Investigation", "Investigative Dossier", "CASE INQUIRY: Why {name} Always Orders 'Just Fries' and Eats Half the Pizza",
     "Photographic plate evidence reviewed with mild amusement.", "Pizza Counter",
     "declared zero appetite at ordering time before conducting quality-control checks on three slices",
     "menu diplomacy", "Required to co-sign future shared appetizer treaties."),
    ("Sports", "Championship Desk", "{name} Sets Campus Record for Longest Unbroken Eye Contact With a Vending Machine",
     "Forty-five seconds of deep snack deliberation captured on timer.", "Ground Floor Lobby",
     "weighed salted chips against chocolate wafers like a chess grandmaster in overtime",
     "vending strategy", "Awarded the Grandmaster Plaque of Row B4."),
    ("Entertainment", "Velvet Carpet Exclusive", "{name} Turns Rainy Dash Across Courtyard Into Slow-Motion Cinema Trailer",
     "Hoodie cape billowed heroically despite minimal wind.", "Central Courtyard",
     "leapt over a two-inch puddle as if auditioning for an action franchise",
     "blockbuster flair", "Invited to direct next year's farewell slideshow."),
    ("Technology News", "Tech Desk Dispatch", "{name} Uses Spreadsheet Conditional Formatting Just to Track Friend Birthday Cakes",
     "Color-coded flavor matrix features frosting variance column.", "Analytics Corner",
     "built a dashboard ranking chocolate, butterscotch, and pineapple cakes by slice velocity",
     "over-engineered dessert", "Honored as Chief Data Officer of Celebrations."),
    ("Campus News", "Campus Dispatch", "{name} Finds Exactly One Working Socket in the Entire Seminar Wing",
     "Extension cord generosity sparks instant circle of gratitude.", "Wing C Hallway",
     "located a hidden wall outlet behind a potted fern using pure instinct",
     "outlet cartography", "Granted permanent VIP status at all study marathons."),
    ("Newsroom Debate", "Prime-Time Panel", "DEBATE: Is {name}'s Habit of Taking 19 Identical Group Selfies Justified?",
     "'Just one more for safety' echoes across campus lawns.", "Sunset Steps",
     "took nineteen frames where nobody moved a millimeter to ensure optimal lighting",
     "burst-photo perfectionism", "Allowed three safety shots plus one candid blink check."),
    ("Exclusive Interview", "One-on-One Sitdown", "LIVE SIT-DOWN: {name} Defends Wearing Sunglasses Indoors After One Bright Morning",
     "'Forgot they were prescription' tops explanation leaderboard.", "Studio Chair B",
     "walked through an entire hallway wearing aviators before realizing the lights were dim",
     "incognito eyewear", "Officially pardoned under the Cool Shades Exemption."),
    ("Friendship Weather", "Doppler Advisory", "BAROMETER: Dramatic Sigh Intensity Rising Around {name} Before Lab Viva",
     "Atmospheric tension dissipates immediately once snacks appear.", "Lab Ante-Room",
     "practiced one dramatic sigh per minute for ten straight minutes before acing the demo",
     "pre-viva theatrics", "Forecast downgraded to Partly Sunny with High Relief."),
    ("Special Reports", "Special Documentary", "FEATURE: {name}'s Twelve-Step Method for Folding Paper Airplanes During Breaks",
     "Aerodynamic twin-wing glider cleared three rows effortlessly.", "Terrace Balcony",
     "engineered a sleek origami dart that circled a ceiling fan twice before landing neatly",
     "paper aviation", "Named Chief Test Pilot of Scrap-Paper Aeronautics."),
    ("Breaking News", "Urgent Bulletin", "{name} Confidently Walks Into Wrong Classroom and Nods for Five Minutes",
     "Polite note-taking continued until thermodynamics equations appeared.", "Room 208",
     "sat down, opened a notebook, and nodded along thoughtfully before spotting the wrong timetable",
     "stealth exit", "Saluted for executing the calmest mid-lecture relocation ever filmed."),
    ("Investigation", "Investigative Dossier", "ARCHIVE PROBE: Who Taught {name} to Say 'Let's Circle Back' in Casual Chats?",
     "Corporate jargon detected during simple breakfast planning.", "Mess Hall",
     "asked friends to 'align on bandwidth' before deciding between idli and poha",
     "boardroom banter", "Fined one complimentary chai for unauthorized synergy usage."),
    ("Sports", "Championship Desk", "{name} Clinches Title in Extreme Backpack-on-One-Shoulder Balancing",
     "Center of gravity defied physics during staircase sprint.", "West Stairwell",
     "carried six hardcover books on one strap without breaking stride or dropping a keychain",
     "asymmetrical athletics", "Awarded the Gold Strap Buckle of Campus Endurance."),
    ("Entertainment", "Velvet Carpet Exclusive", "{name} Premieres Spontaneous Table-Drumming Solo While Waiting for Results",
     "Two steel water bottles joined as backup percussion.", "Canteen Corner",
     "turned a quiet waiting period into a rhythmic concert using only a ruler and notebook",
     "improvised concert", "Signed for an encore at the semester picnic."),
    ("Technology News", "Tech Desk Dispatch", "{name} Clears 14,000 Unread Notifications With One Fearless 'Mark All Read'",
     "Inbox zero achieved in 0.4 seconds; onlookers gasp.", "Library Steps",
     "dismissed three years of promotional badges in a single sweeping thumb tap",
     "digital minimalism", "Inducted into the Hall of Courageous Inbox Resetters."),
    ("Campus News", "Campus Dispatch", "{name} Remembers Everyone's Exact Order Without Writing Anything Down",
     "Twelve custom tea and snack requests delivered with 100% accuracy.", "Tea Counter",
     "memorized sugar levels, spice preferences, and side pickles for an entire row of friends",
     "mnemonic mastery", "Crowned Supreme Quartermaster of Group Tea Runs."),
    ("Newsroom Debate", "Prime-Time Panel", "PRIME DEBATE: Should {name} Stop Giving Directions Using 'Turn Near the Friendly Dog'?",
     "Landmark navigation sparks spirited GPS vs. local lore clash.", "Bus Bay",
     "guided visitors using bakery aromas and neighborhood cats instead of street names",
     "folklore navigation", "Approved as Backup Navigator whenever maps lose signal."),
    ("Exclusive Interview", "One-on-One Sitdown", "INTERVIEW: {name} Explains Why Every Bag Contains Three Hair Ties and a Receipt From 2024",
     "Pocket archaeology reveals fascinating campus history.", "Studio Couch",
     "pulled out an old movie ticket stub while searching for a USB drive",
     "time-capsule pockets", "Granted honorary curator status at the Friendship Museum."),
    ("Friendship Weather", "Doppler Advisory", "FORECAST: Unstoppable Laughter Squall Triggered by {name} Saying Just One Word",
     "Giggle contagion spreads across three study tables in ten seconds.", "Quiet Study Zone",
     "made a tiny deadpan face across the table that caused four people to laugh into their sleeves",
     "laughter meteorology", "Issued a Gentle Chuckle Warning for all library study pods."),
    ("Special Reports", "Special Documentary", "SPECIAL REPORT: Inside {name}'s Quest to Taste Every Street Corn Stall in Town",
     "Butter-lime-chili ratios documented with scientific precision.", "Evening Market",
     "maintained an unbiased scorecard comparing roast crispiness across seven stalls",
     "culinary fieldwork", "Appointed Editor-in-Chief of the Evening Snack Gazette."),
    ("Breaking News", "Urgent Bulletin", "{name} Attempts Quiet Snack Unwrapping in Silent Room and Sounds Like Fireworks",
     "Foil wrapper acoustics amplify tenfold under ceiling fans.", "Seminar Hall",
     "spent ninety painstaking seconds opening a mint wrapper one millimeter at a time",
     "stealth snacking", "Issued a soft cloth pouch for future silent-room snacks."),
    ("Investigation", "Investigative Dossier", "FILE 052: {name} and the Case of the Always-Slightly-Crooked Wall Poster",
     "Spirit-level inspection scheduled after three manual adjustments.", "Club Notice Board",
     "adjusted a club flyer four times until it leaned two degrees in the opposite direction",
     "symmetry quest", "Gifted a miniature pocket level for future bulletin boards."),
    ("Sports", "Championship Desk", "{name} Wins Photo-Finish at Elevators by Pressing Close Door With Telepathic Timing",
     "Zero-second hesitation saves an entire morning commute.", "Academic Block Lift",
     "caught the closing doors with a graceful backpack-first slide worthy of highlight reels",
     "elevator sprints", "Named MVP of Vertical Campus Commuting."),
    ("Entertainment", "Velvet Carpet Exclusive", "{name} Reviews Friends' Outfits Like a High-Fashion Runway Host",
     "Sneaker laces and jacket collars receive enthusiastic ten-out-of-tens.", "Foyer Mirror",
     "hyped up the entire group's Monday hoodies as if reporting from Milan Fashion Week",
     "compliment couture", "Awarded the Golden Microphone of Moral Support."),
    ("Technology News", "Tech Desk Dispatch", "{name} Types Entire Assignment Summary Using Only Voice-to-Text in Whisper Mode",
     "Auto-correct turned 'database normalization' into 'data bass normal station'.", "Study Pod 5",
     "spent ten minutes fixing hilarious autocorrect poetry while whispering into a headset",
     "voice-dictation comedy", "Cleared to publish a glossary of accidental tech puns."),
    ("Campus News", "Campus Dispatch", "{name} Brings Homemade Snacks and Instantly Becomes Most Popular Person on Floor",
     "Tiffin box lid opened to unanimous standing ovation.", "Third Floor Balcony",
     "shared crispy homemade treats that vanished in under forty-five seconds flat",
     "tiffin diplomacy", "Elected Unanimous Friend-of-the-Week by popular acclaim."),
]

assert len(STUDENT_DIRECTORY_NAMES) == 56, f"Expected 56 students, got {len(STUDENT_DIRECTORY_NAMES)}"
assert len(UNIQUE_SCENARIOS) == 56, f"Expected 56 scenarios, got {len(UNIQUE_SCENARIOS)}"


def build_individual_news_package(
    index: int,
    student_name: str,
    variant: int = 0,
) -> dict[str, Any]:
    """Build a unique ~180-word comedy news package for a single student without template cloning."""
    scenario_idx = (index + variant * 17) % len(UNIQUE_SCENARIOS)
    dept, prog_format, headline_tpl, secondary_tpl, location, prop_event, angle, verdict = UNIQUE_SCENARIOS[scenario_idx]

    if variant > 0:
        dept = DEPARTMENTS[(DEPARTMENTS.index(dept) + variant) % len(DEPARTMENTS)]
        headline = f"UPDATE #{variant + 1}: {headline_tpl.format(name=student_name)}"
    else:
        headline = headline_tpl.format(name=student_name)

    news_code = f"FNN-IND-{index + 1:03d}"
    incident_desc = (
        f"In a lighthearted fictional FNN 24×7 comedy scenario set at {location}, "
        f"{student_name} reportedly {prop_event}, sparking amused reactions across the friend circle."
    )

    article = (
        f"NEWSROOM DESK ({location.upper()}) — Viewers tuning into FNN 24×7's {dept} broadcast this hour were treated "
        f"to a purely fictional comedic dispatch spotlighting {student_name}. According to our studio scriptwriters, "
        f"the lighthearted episode began at {location}, where {student_name} {prop_event}. "
        f"While ordinary bystanders might treat such a moment as routine campus life, the FNN 24×7 desk immediately "
        f"recognized its undeniable comedic potential in the field of {angle}. "
        f"Correspondents reviewing the whimsical storyline noted that {secondary_tpl[0].lower() + secondary_tpl[1:]} "
        f"Friends tuning in praised the harmless good humor of the segment, emphasizing that no real misconduct, "
        f"academic claims, or private details are implied—every line is crafted strictly for friendly laughs. "
        f"With studio cameras rolling and real human presenters ready to deliver the bulletin, {student_name}'s "
        f"fictional episode stands out as one of this season's most entertainingly deadpan features on the network."
    )

    anchor_1 = (
        f"Good evening, and welcome to FNN 24×7 {dept}. I am your lead anchor, and tonight we open a completely "
        f"fictional comedy spotlight featuring {student_name}. Reporting from our imaginary timeline at {location}, "
        f"{student_name} allegedly {prop_event}. Remember, folks—zero real credibility, pure friendly satire."
    )

    anchor_2 = (
        f"Thank you. Truly remarkable {angle} work from {student_name} in tonight's fictional script. "
        f"What makes this storyline shine is how effortlessly {secondary_tpl[0].lower() + secondary_tpl[1:]} "
        f"Let's cross live to our human field correspondent at {location} for on-the-scene comedic color."
    )

    reporter = (
        f"Thanks from the studio! I am standing near {location}, where this fictional FNN comedy episode unfolded. "
        f"If the script is anything to go by, watching {student_name} navigate {angle} has brought smiles across the "
        f"entire bulletin board. Everything here is harmless parody crafted solely for entertainment—back to the desk!"
    )

    discussion_topic = f"Evaluating {student_name}'s Fictional Triumph in {angle.title()}"
    questions = [
        f"In this fictional comedy scenario at {location}, what made {student_name}'s move so memorable?",
        f"How would our panel score the {angle} technique on a scale from 1 to 10?",
        "Should FNN 24×7 institute an official trophy for moments like this in future editions?",
    ]
    discussion_script = {
        "topic": discussion_topic,
        "moderator_dialogue": (
            f"Welcome to the FNN 24×7 roundtable. Tonight we examine {student_name}'s lighthearted fictional "
            f"episode centered on {angle}. Panelists, keep it witty and harmless!"
        ),
        "panelist_1_dialogue": (
            f"Honestly, when someone {prop_event} at {location}, you have to admire the commitment to comedy. "
            f"I give it top marks for originality."
        ),
        "panelist_2_dialogue": (
            f"Agreed! Our fictional verdict has to celebrate the sheer entertainment value of {student_name}'s "
            f"headline without taking anything seriously."
        ),
    }

    ticker = (
        f"SOCH TAK INDIVIDUAL SPOTLIGHT [{news_code}]: {headline.upper()} +++ "
        f"LOCATION: {location.upper()} +++ ನಿಮ್ಮ ಸುದ್ದಿ, ನಮ್ಮ ವರದಿ! • FICTIONAL COMEDY +++"
    )[:310]

    return {
        "news_code": news_code,
        "headline": headline[:240],
        "secondary_headline": secondary_tpl[:280],
        "department": dept,
        "programme_format": prog_format,
        "incident_description": incident_desc,
        "article": article,
        "anchor_1_script": anchor_1,
        "anchor_2_script": anchor_2,
        "reporter_script": reporter,
        "discussion_script": discussion_script,
        "discussion_questions": questions,
        "ticker_text": ticker,
        "final_verdict": f"FNN COMEDY VERDICT FOR {student_name.upper()}: {verdict}",
    }


async def regenerate_single_student_package(
    index: int,
    student_name: str,
    next_variant: int,
) -> dict[str, Any]:
    """Regenerate one student's story independently (LLM if configured, otherwise distinct deterministic variant)."""
    settings = get_settings()
    base_pkg = build_individual_news_package(index, student_name, variant=next_variant)
    if not settings.is_ai_configured:
        return base_pkg

    prompt = (
        f"Create ONE completely fresh, harmless fictional comedy TV news package for student '{student_name}' on FNN 24x7.\n"
        "Rules: Friendly harmless humor only; NEVER infer real traits, misconduct, grades, finances, or private life; "
        "return strict JSON with keys: headline, secondary_headline, department, programme_format, incident_description, "
        "article (160-230 words), anchor_1_script, anchor_2_script, reporter_script, discussion_script "
        "({topic, moderator_dialogue, panelist_1_dialogue, panelist_2_dialogue}), discussion_questions (3 strings), "
        "ticker_text, final_verdict."
    )
    try:
        base_url = settings.AI_BASE_URL.rstrip("/") or "https://api.openai.com/v1"
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(
                f"{base_url}/chat/completions",
                headers={"Authorization": f"Bearer {settings.AI_API_KEY}"},
                json={
                    "model": settings.AI_MODEL,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": "Return valid JSON only."},
                        {"role": "user", "content": prompt},
                    ],
                },
            )
            resp.raise_for_status()
            parsed = json.loads(resp.json()["choices"][0]["message"]["content"])
            parsed["news_code"] = base_pkg["news_code"]
            return parsed
    except Exception:
        return base_pkg
