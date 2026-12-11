# Ramen Serve Up

## Purpose
Ramen Serve Up is a restaurant game inspired by the Papa's restaurant games on Coolmath Games. The player runs a ramen shop, takes orders from NPC customers, prepares each bowl, and serves it to the customer who ordered it.  
 
 [**Papa's Pastaria** on Coolmath Games](https://www.coolmathgames.com/0-papas-pastaria/1000) inspired the flow of taking an order, preparing ingredients, and serving a finished dish. Ramen Serve Up applies that flow to a ramen shop with broth choices, meat preparation, vegetable chopping, and player outfits.

## Design
The player and NPC customers share a base class called `Character`. Every character has a name and an outfit. The player can customize their outfit, and each NPC has a preset outfit and a ramen order. 

### WASD Movement and Station Interaction
- The chef starts behind the prep counter. Mei waits outside the restaurant. Open the 
  entrance, choose a table for her, and walk up to her seat to take her order.
- Use W, A, S, and D to move relative to the third-person camera. The camera follows the      
  chef, and the player can look around by dragging or pressing the arrow keys. The chef faces the direction of movement, swings their arms and legs while walking, and settles into a standing pose when they stop.
- When the chef is close enough to a station, show its available
  action, such as "E — Start noodles" or "E — Chop green onion."
  If two stations are in reach, show the nearest one.
- The chef must be near the correct station to take Mei's order, cook,
  chop, plate ingredients, or serve the bowl. If mouse controls are
  still available, they follow the same distance rule.
- Cooking timers continue while the chef is away. The player must
  return to the station to lift the noodles or collect the cooked pork.
- Keep the existing recipe, cooking times, bowl visuals, sound effects,
  and serving rules.

#### Validation
- Walk into a counter and confirm the chef stops at its edge.
- Try using the noodle station from across the room, then walk up
  to it. The action should work only when the chef is close enough.
- Start the noodles, walk to the cutting board, and return. Confirm
  the timer kept running while the chef was away.
- Complete Mei's order by walking between stations and pressing E.


### Milestone 2 — Sound and Visual Polish 
- Improve the 3D kitchen with warm lighting, a wood counter, a tiled backsplash, and distinct stove, cutting board, and plating stations.
- Make the bowl visibly fill as the player adds broth, noodles, pork, and green onion. Keep the order ticket and cooking timers easy to read.
- Play short sound effects for boiling noodles, sizzling pork, chopping green onion, and placing ingredients in the bowl.
- Play different sounds when Mei accepts a bowl and when she rejects one. 
- Add a mute button that silences all game sounds without interrupting play. 


#### Milestone 2 Validation
- Confirm each plated ingredient visibly appears in the bowl.
- Listen for each sound in a regular browser and check that mute works.
- Serve a bowl without pork, then retry with a complete bowl. Check that both outcomes have distinct feedback and that the original rules still pass. 

### 3D Kitchen
Ramen Serve Up is a 3D browser game. The first milestone takes place in one 3D ramen kitchen with a stove, cutting board, plating counter, and NPC customer. The bowl, ingredients, and customer appear as 3D objects in the scene.

The game takes place in a 3D restaurant with walls, windows, an interactive entrance, and dining tables with seats. Customers walk inside and sit at the table the player selects. The chef takes the order at the table, prepares the ramen at the kitchen stations, picks up the bowl, and carries it back to the customer. Press E or click to interact when the chef is close enough.

Use simple 3D shapes for the first milestone. The player must be able to prepare, plate, and serve the first order from the 3D kitchen before we add detailed models or animations.

### In-Game Orders and Cooking HUD
- When the chef takes an order, the customer’s dialogue types out in a speech bubble above their head. If reduced motion is enabled, the full line appears immediately.
- Show the active order and step-by-step recipe in the top-left corner of the game view.
- Show each cooking timer and its readiness status above the corresponding station. Timers keep running when the chef walks away. The chef must return to lift the noodles or collect the pork.
- If a customer rejects a bowl, clear the bowl and reset preparation so the chef can retry the same order. When the customer accepts the bowl, complete the round and allow the next guest to enter.

### Gameplay
1. Take an order from an NPC customer.
2. Cook the noodles and choose the soup base listed on the order.
3. Cook any meats requested.
4. Chop the requested vegetables.
5. Plate the noodles, broth, meats, vegetables, and any other requested toppings in a bowl.
6. Serve the bowl to the customer.

### Character Classes
- `Character` is the base class. It stores a name and an outfit.
- `Player` inherits from `Character` and can change their outfit.
- `NPC` inherits from `Character`. Each NPC has a preset outfit and a `RamenOrder` to give to the player.

### Order and Bowl Classes
- `RamenOrder` stores the soup base, meats, vegetables, and toppings the customer requested.
- `RamenBowl` stores the noodles, soup base, meats, vegetables, and toppings the player actually plated. 
- **Single Responsibility Principle:** `RamenOrder` represents what the customer wants. `RamenBowl` represents what the player prepared. 
- **Interface Segregation Principle:** The serving logic only needs the order details and bowl contents to check a dish.


### Inputs, Outputs, and Serving Rules
- **Inputs:** The player uses the mouse to take an order, choose a broth, start and stop cooking, chop vegetables, add ingredients to the bowl, and serve it.
- **Outputs:** The game displays the current order, cooking timer, ingredient readiness, bowl contents, and customer feedback after serving.
- **Noodles:** Removing the noodles between 6 and 10 seconds, inclusive, cooks them correctly. Before 6 seconds, they are undercooked. After 10 seconds, they are overcooked.
- **Meat:** In the game, pork is ready after 8 seconds. It cannot be added to the bowl before the game marks it ready.
- **Vegetables:** Three clicks on the cutting board prepare the green onion. It cannot be added before the third click.
- **Serving:** A bowl passes when the noodles are cooked correctly and the broth, meat, vegetables, and toppings match the order. Missing or extra ingredients make the bowl incorrect.
- **Feedback:** If the bowl is wrong, the NPC explains the mistake. The game clears the bowl and resets ingredient preparation so the player can retry the same order. If the bowl is correct, the NPC accepts it and the first round ends.


### Priorities

The first milestone is one complete order with clear feedback. The NPC orders miso ramen with pork and green onion, with no additional toppings. Add more broths, customers, and outfit changes after this order can be completed and tested. 

## Execution and Validation 
1. **Developer:** Implement the current milestone using the rules in this document. Report what changed and how to run the game.
2. **Evaluator:** Compare the code against this document. Report any mismatched rules or class responsibilities, with file references.
3. **Tester:** Run the game in a browser. Record the steps, expected result, actual result, and whether each test passed.

I will review both reports, decide which changes are needed, send the fixes to the Developer, and have the Tester rerun failed cases. Once the milestone passes, I will commit and push it to GitHub. I will also continually push and commit for any changes as drafts. 

### Agent Reports

After each milestone, record the reports from all three agents in
[`Agent-Reports.md`](Agent-Reports.md). Add a new section for each
milestone so earlier reports stay visible on GitHub.

- **Developer:** List what was implemented, which files changed, and how to run the game.
- **Evaluator:** List all findings with file references. If no mismatches were found, state that.
- **Tester:** For each test, record the expected result, actual result, and status: Pass, Fail, or Blocked.
- **My review:** Record what I approved, what I sent back for fixes, and the results of any retests.

| Test | Expected result |
| --- | --- |
| Remove noodles at 5, 6, 10, and 11 seconds | Undercooked, correct, correct, and overcooked, respectively. |
| Try to plate pork before 8 seconds | The game blocks it. Pork can be added once it is ready. |
| Try to plate green onion after two chops | The game blocks it. The third chop makes it ready. |
| Serve miso ramen with green onion but no pork | The NPC identifies the missing pork. The bowl clears, ingredient preparation resets, and the same order stays active. |
| Serve correctly cooked noodles with miso, pork, and green onion | The NPC accepts the bowl and the milestone ends. |

