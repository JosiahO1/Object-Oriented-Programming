# Agent Reports

## Third-person camera and in-game order HUD

Earlier milestone reports are in [Agent-Reports.md](Agent-Reports.md).

### Evaluator

- **P3 — Mei’s dialogue can be clipped near the edge of the game view.** At a 370 px scene width, stand 0.50 world units left of table 1’s approach point, turn to a yaw of −2.64 radians and pitch of 0.14 radians, and press **E** to take the order. The Evaluator ran the game’s projection math in JavaScriptCore and found that the anchor was about 19.5 px from the left edge. The visibility check accepts the anchor, but the centered bubble can extend past the scene boundary and lose text. [Projection check](kitchen.js#L1245) · [Scene clipping](styles.css#L60) · [Bubble positioning](styles.css#L76)
- **Design document discrepancy.** The written brief still describes a fixed camera and Mei waiting at a customer counter. The latest requests specify a third-person follow camera with orbit and restaurant table service. The current game also admits the next guest after Mei. [Movement brief](Development.md#L11) · [Fixed camera brief](Development.md#L49) · [Camera implementation](kitchen.js#L1213) · [Guest roster](game.js#L173)
- **Verified in source.** The chef uses a single third-person camera. The order, recipe, bowl summary, sound controls, and station clocks are inside the game view. The speech bubble types above the guest and displays the full line immediately when reduced motion is enabled. Mouse and **E** interactions retain their proximity checks. Timer updates continue independently of proximity. The Evaluator found no additional gameplay regression in the reviewed code. [Game HUD](index.html#L23) · [Station interactions](game.js#L227) · [Dialogue](game.js#L376) · [Timers](game.js#L494) · [Serving](game.js#L744)

### Tester

The Tester ran **headless Chrome 158.0.8127.108** at **1440 × 1050** with software WebGL. All 58 desktop assertions passed. The walk-away test used real elapsed time, and the retry used a controlled cooking clock. Narrow-viewport clipping was outside this browser run.

| Test | Expected result | Actual result | Status |
| --- | --- | --- | --- |
| Move the chef, then press **V** | The camera follows the chef in third person and stays in that view. | The chef remained visible, the camera followed, and **V** left the view unchanged. | Pass |
| Take Mei’s order | The ingredients and recipe appear inside the game view. | The top-left ticket showed miso, pork, green onion, and no toppings, alongside the recipe steps. | Pass |
| Watch Mei place her order | The dialogue types out above her head. | The bubble appeared above seated Mei and progressed from partial text to the full order. | Pass |
| Start noodles and pork, then walk to the cutting board | Each timer appears above its station and keeps running while the chef is out of reach. | Both clocks rendered above their stations. At the cutting board, noodles advanced from 3.0 to 3.6 seconds and pork from 0.6 to 1.2 seconds. | Pass |
| Deliver an empty bowl to Mei’s table | Mei rejects it, resets preparation, and keeps the same order active. | Mei stayed seated with the same miso order. The timers and carrying state reset. | Pass |
| Cook and deliver the correct bowl to Mei’s table | Mei accepts the retry and completes Round 1. | Mei accepted the delivered bowl with correctly cooked noodles, miso, pork, and green onion. Round 1 ended. | Pass |
| Open the door for the next guest | The next guest can enter with a clean order ticket and available seats. | Ren entered with no active order, no assigned table, and the chef’s hands empty. | Pass |
| Check for browser errors after the round | The browser records zero WebGL or JavaScript errors. | The Tester observed zero WebGL and JavaScript errors. | Pass |

### My Review

- **Design direction.** I liked the moving camera and asked to keep third person only, with the camera following the chef and the player able to look around.
- **Changes I requested.** Keep labels inside the game view, have Mei’s order type out above her head, put the active order and recipe in the top-left, and place each cooking timer above its station. The chef still takes the order and delivers the bowl at the customer’s table.
- **Initial review.** I responded positively to the update and asked the Evaluator to review the code and the Tester to verify the game in a browser. The first desktop run passed 58 checks.

## Follow-up review and browser retest

### Evaluator

- **Document discrepancy remains in the saved copy.** The workspace copy of `Development.md` still describes Mei waiting at the customer counter and movement relative to a fixed camera. The Evaluator compared the code against that copy and separately against the proposed third-person and table-service wording shared in chat. [WASD requirements](Development.md#L11) · [3D kitchen requirements](Development.md#L49)
- **P3 — Dialogue can still clip on narrow screens.** At a 370 px scene width, the table 1 reproduction puts the bubble anchor about 20 px from the left edge. JavaScriptCore confirmed that the game still marks the anchor visible. The centered bubble can extend past the scene boundary. [Projection check](kitchen.js#L1245) · [Scene clipping and bubble layout](styles.css#L60)
- **P3 — Facing can differ from travel when sliding along a counter.** In JavaScriptCore, diagonal input into the prep counter moved the chef sideways while the model kept facing diagonally. The facing update uses movement input before collision resolution determines actual displacement. [Player movement](game.js#L65)
- The Evaluator found no other mismatch with the proposed wording in the reviewed follow camera, proximity checks, table service, HUD, timers, or serving and retry behavior. [Camera](kitchen.js#L1213) · [Proximity](game.js#L227) · [HUD](index.html#L23) · [Timers](game.js#L494) · [Serving](game.js#L744)

### Tester

The Tester reran the game independently in **headless Chrome 158.0.8127.108** with software WebGL. All 58 desktop assertions passed at **1440 × 1050**. At **390 × 850**, all seven setup assertions passed and the dialogue clipping check failed. The narrow test set the chef’s position and camera angle directly for reproducibility, then used **E** to admit, seat, and take the order. The desktop flow used keyboard movement and a controlled cooking clock for the successful retry. The walk-away test used real elapsed time.

| Test | Expected result | Actual result | Status |
| --- | --- | --- | --- |
| Move the chef and press **V** | The third-person camera follows the chef and stays in that view. | The chef remained visible, the camera followed, and **V** left the view unchanged. | Pass |
| Admit and seat Mei, then take her order | Mei sits at the selected table. Her in-game ticket shows the order and recipe, and her full dialogue types above her. | Mei sat at table 2. The top-left ticket showed the correct order and recipe, and the speech bubble finished typing above her. | Pass |
| Start noodles and pork, then leave both stations’ reach | The clocks appear above their respective stations and keep running while the chef is away. | Both projected clocks matched their stations. Away from both, the noodle timer advanced from 3.0 to 3.6 seconds and pork from 0.5 to 1.2 seconds. | Pass |
| Deliver an empty bowl, then cook and deliver the correct one | Mei keeps the same order after rejection and accepts the completed retry at her table. | Mei stayed seated with the miso order while the timers and carrying state reset. She accepted the correct retry and Round 1 ended. | Pass |
| Admit the next guest and check for errors | Ren enters with a clean ticket and no WebGL or JavaScript errors occur. | Ren entered with a clean ticket. Chrome recorded zero WebGL and JavaScript errors. | Pass |
| Take Mei’s order at table 1 at a 390 px window width, with the speech anchor near the left edge | The full typed order fits inside the game view. | The completed bubble was marked visible but extended 94.16 px beyond the left edge of the game. The beginning of the order was cut off. | Fail |

### My Review

- I requested another source review and browser run as I updated the brief. The workspace still showed the earlier wording during that run, so the Evaluator checked the proposed wording from chat as well.
- The desktop run passed. The narrow-window test confirmed the clipping found by the Evaluator. The Evaluator also flagged the chef’s facing during a counter slide. Both findings were carried into the next retest.

## Retest against the saved Development.md

The saved brief now describes the third-person follow camera, restaurant table service, and in-game order HUD. That resolves the earlier documentation discrepancy. The chef’s direction during a counter slide still differs from the saved movement rule. [Movement](Development.md#L11) · [Restaurant](Development.md#L49) · [Order HUD](Development.md#L56)

Testing used headless Chrome 158.0.8127.108 with software WebGL. The desktop run at 1440 × 1050 passed all 58 assertions. The walk-away timing check used real elapsed time, and the successful retry used controlled cooking time.

| Test | Expected result | Actual result | Status |
| --- | --- | --- | --- |
| Play Mei’s order on desktop | Follow the chef in third person, seat Mei, display and type the order, and accept a correctly prepared retry after a rejection. | The desktop flow passed through accepted delivery and Ren’s arrival. Chrome recorded zero JavaScript and WebGL errors. | Pass |
| Start both timers and walk out of reach | Both clocks stay tied to their stations and keep counting. | The noodle timer advanced from 3.0 to 3.6 seconds and the pork timer from 0.5 to 1.1 seconds. | Pass |
| Take the order with reduced motion emulated | The full line appears immediately. | The complete line appeared on the first check after pressing **E**, with no typing animation. | Pass |
| Take the order near the left edge at 390 × 850 | The complete bubble stays inside the game view. | At the reproduced table 1 camera angle, the bubble extended 94.16 px past the left edge and cut off the beginning of the order. [Projection](kitchen.js#L1245) · [Clipping](styles.css#L60) | Fail |
| Move diagonally into the prep counter | The chef stops at the counter boundary and faces the direction of any slide along it. | The counter blocked forward travel. A direct check of the player movement method in Chrome moved the chef 0.101 world units sideways while the model kept a diagonal facing. [Player movement](game.js#L65) | Fail |

### My Review

- **Changes I made.** I saved the revised `Development.md` with the third-person WASD controls, restaurant entry and table service, and the in-game order, dialogue, and timer requirements. I asked for another verification against the saved file. The retest confirmed that the earlier documentation discrepancy was resolved. [Movement](Development.md#L11) · [Restaurant](Development.md#L49) · [Order HUD](Development.md#L56)
- **Verified before committing.** The desktop run passed all 58 checks. Reduced-motion dialogue appeared immediately, both timers kept running while the chef was away, and Mei accepted the successful retry after rejecting an empty bowl.
- **Milestone recorded.** I proceeded with commit `ca030eb`, which includes the camera, dialogue, recipe panel, station timers, and updated development brief.
- **Open findings.** At 390 px wide, Mei’s bubble can cut off the beginning of the order. The counter blocks the chef, but the chef can face diagonally during a sideways slide. Both findings reproduced on the final retest and remain open.
