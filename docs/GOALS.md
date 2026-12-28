# Goals: design notes (parked)

Parked on 29 December 2026 for more thought. Nothing is built or approved to build. These notes record a design conversation, so check the open questions with Daniel before starting.

## The problem

Goal setting is more than storing "20-minute 5K". A goal 6 to 10 months away can be demotivating, even when training goes well. Daniel wants the app to **help people practise good goal setting**, not just track a number.

Goals can also cause guilt, or push someone to run through injury, illness or a rest week. How the app behaves when someone is behind, falls short or needs to stop matters more than the progress display.

## Agreed

- A goal is something to **achieve once**, such as a time over a distance. It isn't an amount to keep up, such as 100 km a month. A quota puts you behind just for resting.

## Proposed, not yet confirmed

- **One main goal with smaller steps on the way.** Daniel suggested having both, prompted by the video below. The details aren't settled.
- **Put the next step first and keep the main goal in the background.** With a 22:40 best and a 20:00 goal, the next step might be sub-22.
- **Start from recorded history.** Show the current best and the gap without calling the goal unrealistic.
- **Show distance travelled.** Prefer "started at 22:40, now 21:52" to "1:52 to go".
- **No deadline by default.** Injury can make a goal take longer without ending it.
- **No failed state.** Falling short is another attempt, and the runner can adjust, pause or drop a goal at any time.
- **Never score an easy run against a goal.** That would encourage racing every day.
- **Help choose goals and show progress, but never prescribe training.** The [roadmap](ROADMAP.md) rules out coaching, plans and workouts.
- **Leave out sleep, nutrition and mileage steps.** The app can't see the first two, and mileage brings the quota back.

## Open questions

1. Should the app suggest the next step or only show history? Recommendation: suggest one, show the reason, and let the runner change or skip it.
2. What shows progress when months pass without a faster time? Beating an old ghost on a regular course is one candidate.
3. Which goals count: time over a distance, first time at a distance, beating a chosen ghost, or all three?
4. Can a goal have a race date? If so, are A, B and C targets for the day useful?
5. How many goals can be active at once?
6. Where do goals live, and what happens when one is reached?
7. How do goals relate to course targets, speed medals and best efforts?

## Context

- Course targets in `src/target/` belong to one course. Speed medals have fixed thresholds. Neither can express "a sub-24 5K anywhere", but best efforts could detect it.
- The app only knows about imported runs. Being "behind" may just mean the latest runs haven't been imported.
- [Strava goals](https://support.strava.com/en-us/articles/15401694-goals-on-the-strava-app) are weekly, monthly or yearly amounts of distance, time, elevation or activities.
- [Nick Bester on setting goals](https://www.youtube.com/watch?v=FCdBEtONVDM) recommends a bold but realistic main goal with mini goals and B races on the way. He treats near misses as motivation: sub-2:20 took him seven attempts. He speaks as a coach chasing tight margins, so his intensity isn't a model for the app.

Weekly streaks are a separate feature and don't settle any of these questions.
