export const musicByMood = {
  happy: [
    {
      title: "Keep the sunshine",
      query: "feel good pop",
      note: "Bright pop for a good-energy moment.",
      icon: "sun",
    },
    {
      title: "A little dance break",
      query: "dance hits",
      note: "Something upbeat to move along to.",
      icon: "music",
    },
    {
      title: "Good company",
      query: "happy acoustic",
      note: "Easy acoustic songs to share.",
      icon: "headphones",
    },
  ],
  calm: [
    {
      title: "Stay in the quiet",
      query: "peaceful piano",
      note: "Soft piano for a slower moment.",
      icon: "cloud",
    },
    {
      title: "An unhurried afternoon",
      query: "chill jazz",
      note: "Warm jazz without a rush.",
      icon: "headphones",
    },
    {
      title: "Room to focus",
      query: "lofi instrumental",
      note: "Instrumental beats for your own space.",
      icon: "music",
    },
  ],
  low: [
    {
      title: "A little comfort",
      query: "comfort acoustic",
      note: "Gentle voices and familiar sounds.",
      icon: "heart",
    },
    {
      title: "A small lift",
      query: "uplifting indie",
      note: "Try a brighter sound if that feels right.",
      icon: "sun",
    },
    {
      title: "No words needed",
      query: "soft piano",
      note: "A quiet instrumental place to pause.",
      icon: "headphones",
    },
  ],
  tense: [
    {
      title: "Turn down the pace",
      query: "ambient relaxation",
      note: "Spacious sounds for a quieter break.",
      icon: "wind",
    },
    {
      title: "Loosen your shoulders",
      query: "mellow acoustic",
      note: "An easy-going acoustic soundtrack.",
      icon: "headphones",
    },
    {
      title: "Let some energy out",
      query: "energetic instrumental",
      note: "Music for a walk or a movement break.",
      icon: "music",
    },
  ],
  restless: [
    {
      title: "Move a little",
      query: "upbeat indie",
      note: "A lively soundtrack for a short walk.",
      icon: "sun",
    },
    {
      title: "Make something",
      query: "creative focus instrumental",
      note: "Background music for drawing or writing.",
      icon: "music",
    },
    {
      title: "Land softly",
      query: "chill electronic",
      note: "A gentler beat when you want to settle.",
      icon: "headphones",
    },
  ],
};

// Two distinct playable playlists for every mood (contrast / nuance options).
export const playlistsByMood = {
  happy: [
    {
      id: "happy-golden",
      title: "Golden Hour Pop",
      subtitle: "Bright, sunny chords to carry good momentum.",
      query: "feel good pop",
      vibe: "Upbeat",
      accent: "amber",
      tracks: [
        { id: "hg1", title: "Sunlit Windows", artist: "Moxie Instrumental", duration: 150, bpm: 108, rootHz: 261.63, style: "bright" },
        { id: "hg2", title: "Morning Bicycle", artist: "Moxie Instrumental", duration: 165, bpm: 114, rootHz: 293.66, style: "bright" },
        { id: "hg3", title: "Honey Toast", artist: "Moxie Instrumental", duration: 142, bpm: 102, rootHz: 329.63, style: "warm" },
        { id: "hg4", title: "Open Road Glow", artist: "Moxie Instrumental", duration: 174, bpm: 118, rootHz: 349.23, style: "bright" },
      ],
    },
    {
      id: "happy-acoustic",
      title: "Porchlight Acoustic",
      subtitle: "Warmer, slower melodies for relaxed joy.",
      query: "happy acoustic",
      vibe: "Easygoing",
      accent: "accent",
      tracks: [
        { id: "ha1", title: "Lemon Verbena", artist: "Moxie Instrumental", duration: 168, bpm: 84, rootHz: 220.0, style: "warm" },
        { id: "ha2", title: "Breeze Through Linen", artist: "Moxie Instrumental", duration: 180, bpm: 78, rootHz: 246.94, style: "soft" },
        { id: "ha3", title: "Sunday Sketchbook", artist: "Moxie Instrumental", duration: 155, bpm: 88, rootHz: 261.63, style: "warm" },
        { id: "ha4", title: "Second Cup", artist: "Moxie Instrumental", duration: 160, bpm: 80, rootHz: 196.0, style: "soft" },
      ],
    },
  ],
  calm: [
    {
      id: "calm-piano",
      title: "Still Water Piano",
      subtitle: "Unrushed soft keys with open space between notes.",
      query: "peaceful piano",
      vibe: "Quiet",
      accent: "slate",
      tracks: [
        { id: "cp1", title: "Paper Lanterns", artist: "Moxie Instrumental", duration: 192, bpm: 60, rootHz: 174.61, style: "soft" },
        { id: "cp2", title: "Window Rain", artist: "Moxie Instrumental", duration: 204, bpm: 56, rootHz: 196.0, style: "ambient" },
        { id: "cp3", title: "Slow Horizon", artist: "Moxie Instrumental", duration: 186, bpm: 58, rootHz: 220.0, style: "soft" },
        { id: "cp4", title: "Cedar Drift", artist: "Moxie Instrumental", duration: 210, bpm: 54, rootHz: 164.81, style: "ambient" },
      ],
    },
    {
      id: "calm-lofi",
      title: "Late Afternoon Lo-Fi",
      subtitle: "Warm dusty pads for unhurried reading or study.",
      query: "lofi instrumental",
      vibe: "Focus",
      accent: "plum",
      tracks: [
        { id: "cl1", title: "Study Lamp", artist: "Moxie Instrumental", duration: 176, bpm: 74, rootHz: 207.65, style: "warm" },
        { id: "cl2", title: "Notebook Margins", artist: "Moxie Instrumental", duration: 164, bpm: 76, rootHz: 220.0, style: "warm" },
        { id: "cl3", title: "Tea Steam", artist: "Moxie Instrumental", duration: 188, bpm: 70, rootHz: 185.0, style: "soft" },
        { id: "cl4", title: "Warm Tape", artist: "Moxie Instrumental", duration: 172, bpm: 72, rootHz: 246.94, style: "warm" },
      ],
    },
  ],
  low: [
    {
      id: "low-comfort",
      title: "Soft Blanket",
      subtitle: "Gentle low-register tones that sit quietly with you.",
      query: "comfort acoustic",
      vibe: "Comfort",
      accent: "slate",
      tracks: [
        { id: "lc1", title: "Quiet Porch", artist: "Moxie Instrumental", duration: 195, bpm: 58, rootHz: 146.83, style: "ambient" },
        { id: "lc2", title: "Low Clouds", artist: "Moxie Instrumental", duration: 205, bpm: 54, rootHz: 164.81, style: "soft" },
        { id: "lc3", title: "Held Space", artist: "Moxie Instrumental", duration: 188, bpm: 56, rootHz: 174.61, style: "ambient" },
        { id: "lc4", title: "Dusk Embers", artist: "Moxie Instrumental", duration: 198, bpm: 52, rootHz: 130.81, style: "soft" },
      ],
    },
    {
      id: "low-lift",
      title: "Gentle Lift",
      subtitle: "A brighter indie shift when you want a small nudge.",
      query: "uplifting indie",
      vibe: "Uplift",
      accent: "terracotta",
      tracks: [
        { id: "ll1", title: "First Break of Light", artist: "Moxie Instrumental", duration: 162, bpm: 90, rootHz: 246.94, style: "warm" },
        { id: "ll2", title: "Fresh Sidewalk", artist: "Moxie Instrumental", duration: 170, bpm: 96, rootHz: 261.63, style: "bright" },
        { id: "ll3", title: "Small Momentum", artist: "Moxie Instrumental", duration: 158, bpm: 94, rootHz: 293.66, style: "warm" },
        { id: "ll4", title: "Clearer Sky", artist: "Moxie Instrumental", duration: 176, bpm: 98, rootHz: 329.63, style: "bright" },
      ],
    },
  ],
  tense: [
    {
      id: "tense-unwind",
      title: "Deep Exhale",
      subtitle: "Slow spacious drones crafted to turn down the pace.",
      query: "ambient relaxation",
      vibe: "Decompress",
      accent: "slate",
      tracks: [
        { id: "tu1", title: "Unclenched", artist: "Moxie Instrumental", duration: 210, bpm: 48, rootHz: 130.81, style: "ambient" },
        { id: "tu2", title: "Heavy Curtains", artist: "Moxie Instrumental", duration: 222, bpm: 46, rootHz: 146.83, style: "ambient" },
        { id: "tu3", title: "Warm Stone", artist: "Moxie Instrumental", duration: 196, bpm: 50, rootHz: 164.81, style: "soft" },
        { id: "tu4", title: "Even Breath", artist: "Moxie Instrumental", duration: 204, bpm: 48, rootHz: 123.47, style: "ambient" },
      ],
    },
    {
      id: "tense-release",
      title: "Release Valve",
      subtitle: "Steadier rhythmic pulse to walk or stretch tension out.",
      query: "energetic instrumental",
      vibe: "Move it out",
      accent: "terracotta",
      tracks: [
        { id: "tr1", title: "Brisk Stride", artist: "Moxie Instrumental", duration: 154, bpm: 112, rootHz: 220.0, style: "bright" },
        { id: "tr2", title: "Roll Shoulders", artist: "Moxie Instrumental", duration: 160, bpm: 106, rootHz: 246.94, style: "warm" },
        { id: "tr3", title: "Open Air", artist: "Moxie Instrumental", duration: 148, bpm: 116, rootHz: 261.63, style: "bright" },
        { id: "tr4", title: "Reset Rhythm", artist: "Moxie Instrumental", duration: 168, bpm: 104, rootHz: 196.0, style: "warm" },
      ],
    },
  ],
  restless: [
    {
      id: "restless-channel",
      title: "Channel the Spark",
      subtitle: "Crisp focus pulse for sketching, walking, or creating.",
      query: "creative focus instrumental",
      vibe: "Focus",
      accent: "terracotta",
      tracks: [
        { id: "rc1", title: "Ink & Rhythm", artist: "Moxie Instrumental", duration: 156, bpm: 104, rootHz: 261.63, style: "bright" },
        { id: "rc2", title: "Graph Paper", artist: "Moxie Instrumental", duration: 166, bpm: 108, rootHz: 293.66, style: "warm" },
        { id: "rc3", title: "Bright Idea", artist: "Moxie Instrumental", duration: 149, bpm: 110, rootHz: 329.63, style: "bright" },
        { id: "rc4", title: "In the Flow", artist: "Moxie Instrumental", duration: 174, bpm: 100, rootHz: 220.0, style: "warm" },
      ],
    },
    {
      id: "restless-settle",
      title: "Land Softly",
      subtitle: "Gentler chill grooves to ease busy thoughts downward.",
      query: "chill electronic",
      vibe: "Settle",
      accent: "plum",
      tracks: [
        { id: "rs1", title: "Dusk Transit", artist: "Moxie Instrumental", duration: 184, bpm: 68, rootHz: 174.61, style: "ambient" },
        { id: "rs2", title: "Half-Light", artist: "Moxie Instrumental", duration: 192, bpm: 64, rootHz: 196.0, style: "soft" },
        { id: "rs3", title: "Quiet Signals", artist: "Moxie Instrumental", duration: 178, bpm: 66, rootHz: 164.81, style: "ambient" },
        { id: "rs4", title: "Soft Landing", artist: "Moxie Instrumental", duration: 200, bpm: 60, rootHz: 146.83, style: "soft" },
      ],
    },
  ],
};

// Colored noise profiles for meditation, sleep, breathing, focus & grounding.
export const noiseCatalog = [
  {
    id: "brown",
    label: "Brown Noise",
    shortUse: "Deep thoughts & sleep",
    description: "Warm low rumble like distant ocean surf — slows racing thoughts.",
    hex: "#7A5542",
  },
  {
    id: "green",
    label: "Green Noise",
    shortUse: "Meditation & grounding",
    description: "Soft mid-range hush reminiscent of a quiet forest breeze.",
    hex: "#6B8258",
  },
  {
    id: "pink",
    label: "Pink Noise",
    shortUse: "Steady focus & reading",
    description: "Balanced gentle rainfall texture — softer on ears than white noise.",
    hex: "#B57E88",
  },
  {
    id: "white",
    label: "White Noise",
    shortUse: "Block distractions",
    description: "Even crisp spectrum that masks sudden background chatter.",
    hex: "#8F9AA2",
  },
  {
    id: "black",
    label: "Black Noise",
    shortUse: "Deep rest & hush",
    description: "Ultra-low velvet stillness for evening unwind and quiet meditation.",
    hex: "#3A3330",
  },
  {
    id: "blue",
    label: "Blue Noise",
    shortUse: "Crisp alertness",
    description: "Airy high-tilt sparkle kept smooth for light alert focus.",
    hex: "#5C7D9B",
  },
];

export function spotifySearch(query) {
  return `https://open.spotify.com/search/${encodeURIComponent(query)}`;
}
