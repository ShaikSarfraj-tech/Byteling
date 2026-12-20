"""Narration script. {spoken|display} lets the TTS pronounce a term one way
while captions show it another. *word* marks a highlighted technical keyword."""
TITLE = "The Undersea Cable Files (Episode 1)"
VOICE = "am_michael"
SPEED = 1.08
SENTENCES = [
    ("The internet has a *weak* *spot.* It's on the *ocean* *floor.*", 0.4),
    ("Almost all data between continents runs through undersea *cables.* Satellites carry only a *tiny* share.", 0.4),
    ("February {twenty|*2024,*} {twenty-four.|} The *Red* *Sea.* A cargo ship hit by Houthi missiles drifts with its *anchor* down.", 0.3),
    ("Three cables are *cut,* and about a *quarter* of Red Sea traffic is disrupted.", 0.4),
    ("November. The *Baltic.* Two more cables go dark. A Chinese ship, the *Yi* *Peng* {three,|*3,*} is suspected.", 0.3),
    ("Christmas Day. A tanker, the *Eagle* *S,* drags its anchor through a *power* cable and four *data* cables.", 0.3),
    ("Finland seizes the ship. A court later *dismisses* the charges.", 0.4),
    ("Now, the newest front: the Strait of *Hormuz.* Iran has threatened *permits* and *fees* for the cables below.", 0.4),
    ("The pattern? No one bombs the internet. It's *anchors,* *permits,* and *deniability.*", 0.4),
    ("This case is still *open.*", 0.0),
]
