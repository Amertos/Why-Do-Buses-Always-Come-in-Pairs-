# Why do buses always come in pairs?

yo so you know that thing where you wait forever for a bus and then two of them show up at the same time? it's not bad luck, it's a feedback loop, and i made a tiny city loop so you can watch it happen and mess with it.

4 buses drive around one circle with 8 stops. the little white dots are people waiting. every person takes a bit of time to get on the bus, so a bus with a big crowd at a stop leaves late. and the bus behind it finds almost nobody, barely stops, and catches up. boom: pair.

it's for the Hour of AI Explorables challenge (Hack Club). plain HTML, CSS and JavaScript. no libraries, no backend, no images.

## what you can do

- **tap a bus** (or pick one with the buttons) – selects it
- **boost** – that bus goes 1.8x faster for about 2 seconds. boost the back bus and watch it slam into the one ahead.
- **hold at next stop** – that bus waits 4 extra seconds at its next stop. (if it's already stopped, it waits right there.) hold the back bus of a pair to split them up. good luck keeping them apart.
- **add crowd** – drops 8 people at a random stop. or tap any stop on the map to drop 6 right there.
- **reset** – fresh city, buses evenly spread again

the bar on the right shows how bunched up the buses are (closest gap vs the ideal 90°). when two buses get closer than about 29° a yellow arc shows up between them. that's the pair.

## why it happens (the whole physics)

no real physics here. each bus is just an angle on a circle. 8 stops, 4 buses, and every passenger adds 0.24 seconds to the stop. that's the whole secret:

```
bus ahead:  more people waiting   -> longer stop  -> leaves later
bus behind: almost nobody waiting -> shorter stop -> catches up
```

the bus ahead can never recover, because the gap makes it pick up even more people. the bus behind can never fall back, because there's nobody left for it. the gap closes by itself. real transit people call it "bus bunching" and they genuinely hate it.

## try this

1. just leave it alone for 30 seconds. it bunches up on its own.
2. boost the trailing bus of a pair. it's now glued.
3. hold the trailing bus at a stop. the pair splits... for a bit.
4. drop a crowd right in front of one bus. that bus is doomed.
5. hold the front bus? yeah that makes it worse.

**tip:** which bus is the "trailing" one? the one that comes second. buses drive clockwise on the map. if you're not sure, select a bus and hold it at the next stop, then watch what the gap does.

fyi every stop is capped at 24 waiting people, otherwise the dots would take over the screen.

## files

```
index.html   -> page
style.css    -> dark flat theme, one yellow accent, responsive
app.js       -> the loop, the buses, the drawing (canvas)
```

no build step, no npm, no libraries, no images, no audio files. literally just open `index.html`.

```bash
python -m http.server 8000
# then go to http://localhost:8000
```

works on phone and desktop. the map is drawn on one canvas and scales with the card width.

## known limits

- it's a toy model. real buses have schedules, traffic lights, and drivers who need a bathroom break.
- people never get off the bus here, they just keep "picked up" going up.
- the cap of 24 waiting people per stop is fake. without it the crowd explodes once the buses are fully bunched.
- tapping a stop when a bus is on it selects the bus instead. tiny overlap, i know.
- buses can't drive through each other: there's a minimum gap so they queue up instead.

## credits

made by me for Hack Club's Hour of AI Explorables. built with plain HTML, CSS and JavaScript. no frameworks were harmed.
