# Ramen Serve Up

## Purpose
Ramen Serve Up is a restaurant game inspired by the Papa's restaurant games on Coolmath Games. The player runs a ramen shop, takes orders from NPC customers, prepares each bowl, and serves it to the customer who ordered it.  

## Design
The player and NPC customers share a base class called 'Character'. Every character has a name and an outfit. The player can customize their outfit, and each NPC has a preset outfit and a ramen order. 

### Gameplay
1. Take an order from an NPC customer.
2. Cook the noodles and choose the soup base listed on the order.
3. Cook meats requested.
4. Chop the requested vegetables.
5. Plate the noodles, broth, meats, vegatbles, and any other toppings requested in a bowl.
6. Serve the bowl to the customer.

### Chacater Classes
-'Character' is the abse class. It stores a name and an outfit.
-'Player' inherits from 'Character' and can change their outfit.
-'NPC' inherits from 'Character'. Each NPC has a preset outfit and a 'RamenOrder' to give to the player.

### Order and Bowl Classes
-'RamenOrder' stores the soup base, meats, vegetables, and toppings the customer requested.
-'RamenBowl' stores the noodles, soup base, meats, vegtables, and toppings the player actually played. 



