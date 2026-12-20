-- The Family Kitchen: the guest account's sample family (The Carter Family).
--
-- In plain words:
--   * "Explore as a guest" signs a visitor in as a temporary guest. start_guest_copy() then gives
--     that guest their own private copy of The Carter Family: Guest (owner), Emily and
--     Grandma Ruth, the 28 sample recipes, and a planner synced with Ryan.
--   * The planner is placed around the guest's real "today": this week and the next few weeks,
--     plus three past weeks whose grocery lists were all ticked off (the purchase history).
--   * No one else ever sees a guest's copy. Guests older than 24 hours are deleted every hour,
--     together with everything they had.
--   * The sample itself lives in two tables nobody can read directly; only the actions below use it.

-- Two more recipe fields: the photo's description, and which sample recipe a copy came from.
alter table public.recipes
  add column image_alt text check (char_length(image_alt) <= 300),
  add column sample_key text check (char_length(sample_key) <= 60);

create table public.sample_recipes (
  key text primary key,
  sort integer not null,
  title text not null,
  description text not null,
  servings integer,
  minutes integer,
  cuisine text,
  collection text,
  meal_type text check (meal_type in ('breakfast', 'main', 'salad')),
  source_label text,
  photo boolean not null default false,
  image_alt text,
  healthy boolean not null default false,
  ingredients jsonb not null,
  steps jsonb not null,
  incomplete boolean not null default false,
  missing_note text
);

-- day_offset counts days from the Monday of the guest's current week (0 = this Monday).
create table public.sample_meals (
  day_offset integer not null,
  slot text not null check (slot in ('breakfast', 'main', 'salad')),
  recipe_key text not null references public.sample_recipes (key),
  servings integer not null,
  primary key (day_offset, slot)
);

-- Past weeks whose lists were finished: week_offset -1 is last week. finished_offset is the day
-- (counted from that week's Monday) the last item was ticked.
create table public.sample_finished_weeks (
  week_offset integer primary key check (week_offset < 0),
  finished_offset integer not null check (finished_offset between 0 and 6)
);

alter table public.sample_recipes enable row level security;
alter table public.sample_meals enable row level security;
alter table public.sample_finished_weeks enable row level security;
revoke all on table public.sample_recipes, public.sample_meals, public.sample_finished_weeks from anon, authenticated;

insert into public.sample_recipes (key, sort, title, description, servings, minutes, cuisine, collection, meal_type, source_label, photo, image_alt, healthy, ingredients, steps, incomplete, missing_note) values
  ('butter-chicken', 1, 'Everyday Butter Chicken', 'A weeknight version of the classic, with tomato, butter and warm spices, finished with yogurt instead of heavy cream.', 4, 45, 'Indian', 'Murgh Magic', 'main', 'Family recipe', true, 'Butter chicken with rice and naan', false, '[{"name":"Chicken thigh","qty":700,"unit":"g","category":"Protein"},{"name":"Plain yogurt","qty":200,"unit":"g","category":"Dairy"},{"name":"Tomato passata","qty":400,"unit":"g","category":"Pantry"},{"name":"Butter","qty":40,"unit":"g","category":"Dairy"},{"name":"Yellow onion","qty":1,"unit":"","category":"Produce"},{"name":"Garlic","qty":4,"unit":"cloves","category":"Produce"},{"name":"Garam masala","qty":2,"unit":"tsp","category":"Pantry"},{"name":"Basmati rice","qty":300,"unit":"g","category":"Pantry"}]'::jsonb, '["Marinate the chicken in yogurt, half the garam masala and salt for at least 20 minutes.","Soften the onion in butter, add garlic and the remaining spices, then the passata. Simmer 10 minutes.","Add the chicken and simmer until cooked through, about 12 minutes.","Rest 5 minutes and serve over basmati rice with naan."]'::jsonb, false, null),
  ('chicken-biryani', 2, 'Sunday Chicken Biryani', 'Layered saffron rice and spiced chicken, sealed and steamed. The one that fills the house with smell before it fills plates.', 6, 75, 'Indian', 'Rice and Shine', 'main', 'Family recipe', true, 'Chicken biryani with raita', false, '[{"name":"Chicken thigh","qty":800,"unit":"g","category":"Protein"},{"name":"Basmati rice","qty":500,"unit":"g","category":"Pantry"},{"name":"Plain yogurt","qty":250,"unit":"g","category":"Dairy"},{"name":"Yellow onion","qty":3,"unit":"","category":"Produce"},{"name":"Saffron","qty":1,"unit":"pinch","category":"Pantry"},{"name":"Biryani masala","qty":3,"unit":"tbsp","category":"Pantry"},{"name":"Fresh cilantro","qty":1,"unit":"bunch","category":"Produce"},{"name":"Ghee","qty":2,"unit":"tbsp","category":"Dairy"}]'::jsonb, '["Fry the onions until deep golden; set half aside for the top.","Marinate chicken in yogurt and biryani masala for 30 minutes.","Parboil the rice to 70% cooked, then layer rice and chicken in a heavy pot.","Scatter saffron milk, fried onions and cilantro, seal with a lid and steam on low for 25 minutes. Rest 10 before opening."]'::jsonb, false, null),
  ('smash-burgers', 3, 'Weeknight Smash Burgers', 'Thin patties smashed hard onto a hot pan for crisp, lacy edges, stacked in toasted buns with pickles and burger sauce.', 4, 25, 'American', 'Beef and Beyond', 'main', 'Family recipe', true, 'A double smash burger with lettuce, cheese and pickles in a sesame bun', false, '[{"name":"Ground beef","qty":600,"unit":"g","category":"Protein"},{"name":"Burger buns","qty":4,"unit":"","category":"Bakery"},{"name":"Cheese slices","qty":4,"unit":"","category":"Dairy"},{"name":"Iceberg lettuce","qty":0.5,"unit":"head","category":"Produce"},{"name":"Tomatoes","qty":1,"unit":"","category":"Produce"},{"name":"Red onion","qty":1,"unit":"","category":"Produce"},{"name":"Pickles","qty":80,"unit":"g","category":"Pantry"},{"name":"Mayonnaise","qty":4,"unit":"tbsp","category":"Pantry"},{"name":"Ketchup","qty":2,"unit":"tbsp","category":"Pantry"},{"name":"Yellow mustard","qty":1,"unit":"tsp","category":"Pantry"}]'::jsonb, '["Stir the mayonnaise, ketchup and mustard into a burger sauce. Slice the tomato, onion and pickles.","Divide the beef into 8 loose balls. Do not pack them tight.","Smash two balls flat in a ripping-hot dry pan, season, and cook 90 seconds until the edges crisp. Flip, add cheese and stack the patties in pairs.","Toast the buns in the beef fat, then build: sauce, lettuce, patties, tomato, onion and pickles."]'::jsonb, false, null),
  ('tandoori-tikka', 4, 'Tandoori Fish Tikka', 'Firm white fish in a smoky yogurt marinade, grilled until the edges char. Friday''s favourite.', 4, 30, 'Indian', 'Fish Fryday', 'main', 'Family recipe', false, null, true, '[{"name":"White fish fillets","qty":600,"unit":"g","category":"Protein"},{"name":"Plain yogurt","qty":150,"unit":"g","category":"Dairy"},{"name":"Lemon","qty":1,"unit":"","category":"Produce"},{"name":"Tandoori masala","qty":2,"unit":"tbsp","category":"Pantry"},{"name":"Garlic","qty":3,"unit":"cloves","category":"Produce"},{"name":"Fresh cilantro","qty":0.5,"unit":"bunch","category":"Produce"}]'::jsonb, '["Pat the fish dry and salt it for 10 minutes, then wipe off the moisture.","Coat in yogurt, tandoori masala, garlic and lemon juice. Rest 20 minutes.","Grill or broil 4–5 minutes per side until the edges char.","Serve with lemon wedges and cilantro."]'::jsonb, false, null),
  ('fish-tacos', 5, 'Grilled Tilapia Fish Tacos', 'Charred tilapia, crunchy cabbage and a lime-yogurt sauce in warm tortillas. No frying, no fuss.', 4, 25, 'Mexican', 'Fish Fryday', 'main', 'Family recipe', true, 'Grilled fish tacos with cabbage and lime', true, '[{"name":"Tilapia fillets","qty":500,"unit":"g","category":"Protein"},{"name":"Corn tortillas","qty":8,"unit":"","category":"Bakery"},{"name":"Red cabbage","qty":0.5,"unit":"head","category":"Produce"},{"name":"Lime","qty":2,"unit":"","category":"Produce"},{"name":"Plain yogurt","qty":120,"unit":"g","category":"Dairy"},{"name":"Avocado","qty":1,"unit":"","category":"Produce"},{"name":"Smoked paprika","qty":1,"unit":"tsp","category":"Pantry"}]'::jsonb, '["Season the tilapia with paprika, cumin and salt; grill 3–4 minutes per side.","Stir lime juice and zest into the yogurt for the sauce.","Char the tortillas directly over a flame or in a dry pan.","Fill with fish, cabbage, avocado and sauce."]'::jsonb, false, null),
  ('spaghetti-pomodoro', 6, 'Spaghetti al Pomodoro', 'Italy''s simplest pasta done properly, with a bright tomato sauce, plenty of garlic and basil torn in at the end. No cream, no fuss.', 4, 30, 'Italian', 'Veggie Vibes', 'main', 'Family recipe', true, 'A bowl of spaghetti in tomato sauce with fresh basil', true, '[{"name":"Spaghetti","qty":400,"unit":"g","category":"Pantry"},{"name":"Tomato passata","qty":500,"unit":"g","category":"Pantry"},{"name":"Cherry tomatoes","qty":200,"unit":"g","category":"Produce"},{"name":"Garlic","qty":4,"unit":"cloves","category":"Produce"},{"name":"Olive oil","qty":3,"unit":"tbsp","category":"Pantry"},{"name":"Fresh basil","qty":1,"unit":"bunch","category":"Produce"},{"name":"Chilli flakes","qty":0.5,"unit":"tsp","category":"Pantry"}]'::jsonb, '["Cook the spaghetti in well-salted water until just shy of done. Save a mug of the pasta water.","Warm the olive oil with sliced garlic and chilli flakes until fragrant, not browned.","Add the cherry tomatoes and passata; simmer 12 minutes until glossy.","Toss the pasta through the sauce with splashes of pasta water until it clings. Tear in the basil and serve."]'::jsonb, false, null),
  ('rogan-josh', 7, 'Slow Mutton Rogan Josh', 'Bone-in mutton braised low and slow with browned onions and whole spices until the gravy turns deep red.', 6, 110, 'Indian', 'Mutton Mania', 'main', 'Family recipe', true, 'Mutton rogan josh in a brass bowl', false, '[{"name":"Mutton, bone-in","qty":900,"unit":"g","category":"Protein"},{"name":"Yellow onion","qty":3,"unit":"","category":"Produce"},{"name":"Tomato passata","qty":300,"unit":"g","category":"Pantry"},{"name":"Plain yogurt","qty":150,"unit":"g","category":"Dairy"},{"name":"Ginger","qty":30,"unit":"g","category":"Produce"},{"name":"Kashmiri chilli powder","qty":2,"unit":"tsp","category":"Pantry"},{"name":"Whole cardamom","qty":6,"unit":"pods","category":"Pantry"}]'::jsonb, '["Brown the mutton in batches and set aside.","Cook the onions until dark golden, add ginger, spices and passata.","Return the mutton with yogurt and water; braise covered on low for 90 minutes.","Rest 15 minutes. Serve with rice or naan."]'::jsonb, false, null),
  ('buttermilk-pancakes', 8, 'Buttermilk Pancakes with Blueberries', 'Tall, fluffy American pancakes with blueberries in every bite. The batter should stay lumpy. That is the secret.', 4, 20, 'American', 'The Breakfast Table', 'breakfast', 'Family recipe', true, 'A stack of blueberry pancakes with maple syrup', false, '[{"name":"All-purpose flour","qty":250,"unit":"g","category":"Pantry"},{"name":"Baking powder","qty":2,"unit":"tsp","category":"Pantry"},{"name":"Sugar","qty":2,"unit":"tbsp","category":"Pantry"},{"name":"Buttermilk","qty":300,"unit":"ml","category":"Dairy"},{"name":"Eggs","qty":2,"unit":"","category":"Dairy"},{"name":"Butter","qty":40,"unit":"g","category":"Dairy"},{"name":"Blueberries","qty":150,"unit":"g","category":"Produce"},{"name":"Maple syrup","qty":4,"unit":"tbsp","category":"Pantry"}]'::jsonb, '["Whisk the flour, baking powder, sugar and a pinch of salt in a big bowl.","Whisk buttermilk, eggs and melted butter separately, then fold into the dry mix until just combined. Rest 5 minutes.","Ladle batter into a buttered pan over medium heat, scatter blueberries on top, and flip when bubbles cover the surface.","Stack high with more butter and maple syrup."]'::jsonb, false, null),
  ('mutton-kofta', 9, 'Mutton Kofta in Tomato Gravy', 'Hand-rolled spiced koftas simmered (never boiled hard) in a silky tomato and onion gravy.', 4, 55, 'Pakistani', 'Mutton Mania', 'main', 'Family recipe', false, null, false, '[{"name":"Ground mutton","qty":500,"unit":"g","category":"Protein"},{"name":"Yellow onion","qty":2,"unit":"","category":"Produce"},{"name":"Tomato passata","qty":350,"unit":"g","category":"Pantry"},{"name":"Green chillies","qty":2,"unit":"","category":"Produce"},{"name":"Fresh cilantro","qty":0.5,"unit":"bunch","category":"Produce"},{"name":"Garam masala","qty":1.5,"unit":"tsp","category":"Pantry"},{"name":"Plain yogurt","qty":100,"unit":"g","category":"Dairy"}]'::jsonb, '["Blitz onion, chillies and cilantro; mix half into the mutton with salt and garam masala.","Roll into walnut-sized koftas and chill 20 minutes.","Make the gravy with the remaining onion mix, passata and yogurt.","Lower the koftas in gently and simmer 20 minutes without stirring hard."]'::jsonb, false, null),
  ('greek-salad', 10, 'Greek Village Salad', 'Chunky tomatoes and cucumber, olives and a slab of feta under olive oil and oregano. Chop big, dress simply.', 4, 15, 'Greek', 'Crunchy and Fresh', 'salad', 'Family recipe', true, 'Greek salad with feta, olives, cucumber and tomatoes', true, '[{"name":"Tomatoes","qty":3,"unit":"","category":"Produce"},{"name":"Cucumber","qty":1,"unit":"","category":"Produce"},{"name":"Red onion","qty":1,"unit":"","category":"Produce"},{"name":"Kalamata olives","qty":100,"unit":"g","category":"Pantry"},{"name":"Feta cheese","qty":150,"unit":"g","category":"Dairy"},{"name":"Olive oil","qty":3,"unit":"tbsp","category":"Pantry"},{"name":"Lemon","qty":0.5,"unit":"","category":"Produce"},{"name":"Dried oregano","qty":1,"unit":"tsp","category":"Pantry"}]'::jsonb, '["Cut the tomatoes and cucumber into big chunks and slice the onion thin.","Salt the onion for 5 minutes, then rinse and drain to take off the bite.","Tumble everything with the olives, olive oil and lemon juice.","Lay the feta on top in slabs, dust with oregano, and let everyone break it up at the table."]'::jsonb, false, null),
  ('samosa-chaat', 11, 'Samosa Chaat', 'Crushed samosas under spiced chickpeas, whipped yogurt, two chutneys and a snowfall of sev.', 4, 20, 'Indian', 'Chaat and Chutney', 'main', 'Family recipe', true, 'Samosa chaat with yogurt, chutneys and sev', false, '[{"name":"Vegetable samosas","qty":4,"unit":"","category":"Bakery"},{"name":"Chickpeas, canned","qty":400,"unit":"g","category":"Pantry"},{"name":"Plain yogurt","qty":200,"unit":"g","category":"Dairy"},{"name":"Tamarind chutney","qty":4,"unit":"tbsp","category":"Pantry"},{"name":"Mint chutney","qty":3,"unit":"tbsp","category":"Pantry"},{"name":"Red onion","qty":1,"unit":"","category":"Produce"},{"name":"Sev","qty":40,"unit":"g","category":"Pantry"}]'::jsonb, '["Warm the samosas until crisp and break each into 3–4 pieces.","Season the chickpeas with chaat masala and a little of their liquid; warm through.","Layer samosa pieces, chickpeas and whipped salted yogurt.","Finish with both chutneys, red onion and sev. Eat immediately."]'::jsonb, false, null),
  ('bbq-chicken', 12, 'BBQ Grilled Chicken and Corn', 'Smoky-sweet glazed chicken thighs with charred corn. The sauce goes on at the end so it caramelises instead of burning.', 4, 40, 'American', 'Murgh Magic', 'main', 'Family recipe', true, 'Barbecue glazed grilled chicken thighs with corn on the cob', true, '[{"name":"Chicken thigh","qty":800,"unit":"g","category":"Protein"},{"name":"BBQ sauce","qty":180,"unit":"ml","category":"Pantry"},{"name":"Smoked paprika","qty":2,"unit":"tsp","category":"Pantry"},{"name":"Garlic powder","qty":1,"unit":"tsp","category":"Pantry"},{"name":"Brown sugar","qty":1,"unit":"tbsp","category":"Pantry"},{"name":"Apple cider vinegar","qty":1,"unit":"tbsp","category":"Pantry"},{"name":"Corn on the cob","qty":4,"unit":"","category":"Produce"}]'::jsonb, '["Rub the chicken with paprika, garlic powder, brown sugar and salt. Rest 20 minutes if you have time.","Grill over medium-high heat for 6–7 minutes per side, until nearly cooked through.","Stir the vinegar into the BBQ sauce, brush it over the chicken and grill 2 more minutes per side until sticky and charred at the edges.","Char the corn alongside, rest the chicken 5 minutes, and serve with extra sauce."]'::jsonb, false, null),
  ('cucumber-raita', 13, 'Cucumber Raita', 'The cool counterweight to every spicy main: grated cucumber folded into yogurt with roasted cumin.', 4, 10, 'Indian', 'Crunchy and Fresh', 'salad', 'Family recipe', true, 'Cucumber raita with mint', true, '[{"name":"Cucumber","qty":1,"unit":"","category":"Produce"},{"name":"Plain yogurt","qty":300,"unit":"g","category":"Dairy"},{"name":"Roasted cumin powder","qty":0.5,"unit":"tsp","category":"Pantry"},{"name":"Fresh mint","qty":8,"unit":"leaves","category":"Produce"}]'::jsonb, '["Grate the cucumber, salt lightly and squeeze out the water after 5 minutes.","Whisk the yogurt until smooth.","Fold in cucumber, cumin and chopped mint. Chill until serving."]'::jsonb, false, null),
  ('ratatouille', 14, 'French Ratatouille', 'Provence on a plate, with eggplant, zucchini and peppers baked slowly over a garlicky tomato base until silky.', 4, 60, 'French', 'Veggie Vibes', 'main', 'Family recipe', true, 'Ratatouille with layered eggplant, zucchini and tomato in a baking dish', true, '[{"name":"Eggplant","qty":1,"unit":"","category":"Produce"},{"name":"Zucchini","qty":2,"unit":"","category":"Produce"},{"name":"Bell peppers","qty":2,"unit":"","category":"Produce"},{"name":"Tomatoes","qty":4,"unit":"","category":"Produce"},{"name":"Yellow onion","qty":1,"unit":"","category":"Produce"},{"name":"Garlic","qty":4,"unit":"cloves","category":"Produce"},{"name":"Olive oil","qty":4,"unit":"tbsp","category":"Pantry"},{"name":"Herbes de Provence","qty":2,"unit":"tsp","category":"Pantry"},{"name":"Fresh basil","qty":0.5,"unit":"bunch","category":"Produce"}]'::jsonb, '["Heat the oven to 180°C / 350°F. Soften the onion and one chopped pepper in olive oil, add garlic and two chopped tomatoes, and simmer into a sauce.","Slice the eggplant, zucchini and remaining tomatoes into thin rounds.","Spread the sauce in a baking dish and layer the vegetable rounds over it in overlapping rows. Drizzle with olive oil, herbs and salt.","Cover and bake 35 minutes, then uncover for 10 more until tender and glossy. Finish with basil."]'::jsonb, false, null),
  ('kebab-platter', 15, 'Chicken Seekh Kebabs', 'Hand-shaped kebabs with green chilli and coriander, grilled and rested under foil with a squeeze of lemon.', 4, 35, 'Pakistani', 'Small Plates', 'main', 'Family recipe', true, 'Grilled chicken seekh kebabs with salads and dips', true, '[{"name":"Ground chicken","qty":600,"unit":"g","category":"Protein"},{"name":"Yellow onion","qty":1,"unit":"","category":"Produce"},{"name":"Green chillies","qty":3,"unit":"","category":"Produce"},{"name":"Fresh cilantro","qty":1,"unit":"bunch","category":"Produce"},{"name":"Ginger","qty":20,"unit":"g","category":"Produce"},{"name":"Lemon","qty":1,"unit":"","category":"Produce"},{"name":"Seekh kebab spice mix","qty":2,"unit":"tbsp","category":"Pantry"}]'::jsonb, '["Squeeze the grated onion dry, then mix everything and knead for 2 minutes.","Chill 30 minutes, then shape onto skewers with wet hands.","Grill, turning often, for 10–12 minutes until charred at the edges.","Rest under foil 5 minutes and finish with lemon."]'::jsonb, false, null),
  ('masala-dosa', 16, 'Masala Dosa with Potato Filling', 'Crisp fermented crepes around turmeric potatoes, with sambar and chutney. Weekend breakfast, worth the wait.', 4, 40, 'Indian', 'The Breakfast Table', 'breakfast', 'Family recipe', true, 'Masala dosa with sambar and coconut chutney', true, '[{"name":"Dosa batter","qty":500,"unit":"g","category":"Pantry"},{"name":"Yukon Gold potatoes","qty":500,"unit":"g","category":"Produce"},{"name":"Yellow onion","qty":1,"unit":"","category":"Produce"},{"name":"Mustard seeds","qty":1,"unit":"tsp","category":"Pantry"},{"name":"Curry leaves","qty":10,"unit":"","category":"Produce"},{"name":"Turmeric","qty":0.5,"unit":"tsp","category":"Pantry"},{"name":"Toor dal (for sambar)","qty":150,"unit":"g","category":"Pantry"}]'::jsonb, '["Boil and roughly crush the potatoes.","Temper mustard seeds and curry leaves, soften the onion, add turmeric and potatoes.","Spread batter thin on a hot tawa, drizzle oil and cook until crisp.","Fill, fold and serve with sambar and chutney."]'::jsonb, false, null),
  ('cobb-salad', 17, 'Grilled Chicken Cobb Salad', 'The American classic in neat rows: grilled chicken, egg, avocado and tomato over crunchy lettuce with a lemon-mustard dressing.', 4, 25, 'American', 'Crunchy and Fresh', 'salad', 'Family recipe', true, 'Cobb salad with grilled chicken, egg, avocado and tomatoes in rows', true, '[{"name":"Chicken breast","qty":400,"unit":"g","category":"Protein"},{"name":"Romaine lettuce","qty":1,"unit":"head","category":"Produce"},{"name":"Eggs","qty":4,"unit":"","category":"Dairy"},{"name":"Avocado","qty":1,"unit":"","category":"Produce"},{"name":"Cherry tomatoes","qty":200,"unit":"g","category":"Produce"},{"name":"Cucumber","qty":1,"unit":"","category":"Produce"},{"name":"Mayonnaise","qty":3,"unit":"tbsp","category":"Pantry"},{"name":"Lemon","qty":1,"unit":"","category":"Produce"},{"name":"Dijon mustard","qty":1,"unit":"tsp","category":"Pantry"}]'::jsonb, '["Season and grill the chicken 5–6 minutes per side; rest, then slice.","Boil the eggs for 9 minutes, cool in cold water and quarter them.","Whisk mayonnaise, lemon juice, mustard and a splash of water into a pourable dressing.","Arrange lettuce in a wide bowl and lay chicken, egg, avocado, tomatoes and cucumber over it in rows. Dress at the table."]'::jsonb, false, null),
  ('gulab-jamun', 18, 'Gulab Jamun', 'Soft milk dumplings soaked in cardamom-rose syrup. Make them a day ahead. They only get better.', 6, 50, 'Indian', 'Something Sweet', 'main', 'Family recipe', true, 'Gulab jamun in syrup with pistachio', false, '[{"name":"Milk powder","qty":200,"unit":"g","category":"Pantry"},{"name":"All-purpose flour","qty":60,"unit":"g","category":"Pantry"},{"name":"Sugar","qty":300,"unit":"g","category":"Pantry"},{"name":"Whole milk","qty":80,"unit":"ml","category":"Dairy"},{"name":"Ghee","qty":2,"unit":"tbsp","category":"Dairy"},{"name":"Cardamom","qty":4,"unit":"pods","category":"Pantry"},{"name":"Pistachios","qty":20,"unit":"g","category":"Pantry"}]'::jsonb, '["Make a soft dough from milk powder, flour, ghee and just enough milk. Rest 10 minutes.","Roll crack-free balls with greased palms.","Fry on medium-low, turning constantly, until deep golden.","Soak in warm cardamom syrup for at least 2 hours. Top with pistachios."]'::jsonb, false, null),
  ('chicken-paella', 19, 'Spanish Chicken Paella', 'Saffron rice cooked undisturbed in a wide pan so the bottom crisps, with chicken, peppers and peas, finished with lemon.', 4, 55, 'Spanish', 'Rice and Shine', 'main', 'Family recipe', true, 'Chicken paella with saffron rice, peas and peppers in a wide pan', true, '[{"name":"Chicken thigh","qty":700,"unit":"g","category":"Protein"},{"name":"Paella rice","qty":320,"unit":"g","category":"Pantry"},{"name":"Bell peppers","qty":2,"unit":"","category":"Produce"},{"name":"Green peas","qty":150,"unit":"g","category":"Produce"},{"name":"Tomato passata","qty":200,"unit":"g","category":"Pantry"},{"name":"Chicken stock","qty":900,"unit":"ml","category":"Pantry"},{"name":"Smoked paprika","qty":2,"unit":"tsp","category":"Pantry"},{"name":"Saffron","qty":1,"unit":"pinch","category":"Pantry"},{"name":"Garlic","qty":4,"unit":"cloves","category":"Produce"},{"name":"Olive oil","qty":3,"unit":"tbsp","category":"Pantry"},{"name":"Lemon","qty":1,"unit":"","category":"Produce"}]'::jsonb, '["Brown the chicken well in olive oil in a wide pan; set aside.","Soften the peppers and garlic, stir in paprika and passata, and cook down for 5 minutes.","Add the rice, hot stock and saffron. Nestle the chicken back in and simmer without stirring for 18 minutes.","Scatter the peas, cook 5 more minutes until the liquid is absorbed, then rest off the heat under a cloth for 5 minutes. Serve with lemon wedges."]'::jsonb, false, null),
  ('lauki-curry', 20, 'Lauki (Bottle Gourd) Curry', 'A light, home-style bottle gourd curry with tomato and cumin, the kind of everyday sabzi that never gets written down.', 4, 30, 'Indian', 'Veggie Vibes', 'main', 'Family recipe', false, null, true, '[{"name":"Bottle gourd (lauki)","qty":1,"unit":"","category":"Produce"},{"name":"Tomatoes","qty":2,"unit":"","category":"Produce"},{"name":"Yellow onion","qty":1,"unit":"","category":"Produce"},{"name":"Cumin seeds","qty":1,"unit":"tsp","category":"Pantry"},{"name":"Turmeric","qty":0.5,"unit":"tsp","category":"Pantry"},{"name":"Fresh cilantro","qty":0.5,"unit":"bunch","category":"Produce"}]'::jsonb, '["Temper cumin seeds, then soften the onion.","Add tomatoes and spices; cook until the oil glistens at the edges.","Add peeled, cubed lauki and a splash of water. Cover and simmer 15 minutes.","Finish with cilantro. Serve with rotis or rice."]'::jsonb, false, null),
  ('dal-tadka', 21, 'Yellow Dal Tadka', 'Comfort in a bowl: soft toor dal under a sizzling garlic and dried chilli tempering.', 4, 35, 'Indian', 'Veggie Vibes', 'main', 'Family recipe', false, null, true, '[{"name":"Toor dal","qty":250,"unit":"g","category":"Pantry"},{"name":"Garlic","qty":5,"unit":"cloves","category":"Produce"},{"name":"Dried red chillies","qty":2,"unit":"","category":"Pantry"},{"name":"Ghee","qty":1.5,"unit":"tbsp","category":"Dairy"},{"name":"Turmeric","qty":0.5,"unit":"tsp","category":"Pantry"},{"name":"Lemon","qty":0.5,"unit":"","category":"Produce"}]'::jsonb, '["Pressure-cook or simmer the dal with turmeric until completely soft; whisk smooth.","Heat ghee and fry garlic and chillies until the garlic is golden.","Pour the sizzling tadka over the dal and cover for 2 minutes.","Add lemon juice and salt to taste."]'::jsonb, false, null),
  ('apple-pie', 22, 'Classic Apple Pie', 'Cinnamon apples under a flaky, sugar-dusted crust. Let it cool before slicing or the filling will run. Patience pays.', 8, 75, 'American', 'Something Sweet', 'main', 'Family recipe', true, 'A slice of apple pie with a flaky golden crust', false, '[{"name":"Apples","qty":6,"unit":"","category":"Produce"},{"name":"All-purpose flour","qty":300,"unit":"g","category":"Pantry"},{"name":"Butter","qty":170,"unit":"g","category":"Dairy"},{"name":"Sugar","qty":150,"unit":"g","category":"Pantry"},{"name":"Ground cinnamon","qty":1.5,"unit":"tsp","category":"Pantry"},{"name":"Lemon","qty":1,"unit":"","category":"Produce"},{"name":"Cornflour","qty":2,"unit":"tbsp","category":"Pantry"},{"name":"Eggs","qty":1,"unit":"","category":"Dairy"}]'::jsonb, '["Rub cold butter into the flour with a pinch of salt, bring together with ice water, and chill the dough 30 minutes.","Toss sliced apples with sugar, cinnamon, lemon juice and cornflour.","Line a pie dish with half the dough, fill with apples, and cover with the rest, crimping the edges. Brush with beaten egg and cut vents.","Bake at 200°C / 400°F for 20 minutes, then 180°C / 350°F for 35 more, until deep golden and bubbling. Cool at least an hour."]'::jsonb, false, null),
  ('beef-chilli', 23, 'Dry Beef Chilli Fry', 'Strips of beef flash-fried with peppers, soy and green chillies. Serve over plain rice and let the sauce do the talking.', 4, 30, 'Indo-Chinese', 'Beef and Beyond', 'main', 'Family recipe', false, null, false, '[{"name":"Beef strips","qty":500,"unit":"g","category":"Protein"},{"name":"Bell peppers","qty":2,"unit":"","category":"Produce"},{"name":"Soy sauce","qty":3,"unit":"tbsp","category":"Pantry"},{"name":"Green chillies","qty":3,"unit":"","category":"Produce"},{"name":"Garlic","qty":4,"unit":"cloves","category":"Produce"},{"name":"Cornflour","qty":1,"unit":"tbsp","category":"Pantry"},{"name":"Spring onions","qty":3,"unit":"","category":"Produce"}]'::jsonb, '["Coat the beef in cornflour, soy and a pinch of sugar.","Sear in a smoking-hot wok in batches; set aside.","Stir-fry peppers, garlic and chillies for 2 minutes.","Return the beef, toss with the remaining soy and spring onions."]'::jsonb, false, null),
  ('cottage-pie', 24, 'British Cottage Pie', 'Beef and vegetables in a rich gravy under fork-ridged mashed potato. Britain''s answer to a cold evening.', 6, 65, 'British', 'Beef and Beyond', 'main', 'Family recipe', true, 'Cottage pie with a golden mashed potato top', false, '[{"name":"Ground beef","qty":700,"unit":"g","category":"Protein"},{"name":"Yukon Gold potatoes","qty":900,"unit":"g","category":"Produce"},{"name":"Carrots","qty":3,"unit":"","category":"Produce"},{"name":"Yellow onion","qty":1,"unit":"","category":"Produce"},{"name":"Green peas","qty":150,"unit":"g","category":"Produce"},{"name":"Tomato passata","qty":200,"unit":"g","category":"Pantry"},{"name":"Beef stock","qty":300,"unit":"ml","category":"Pantry"},{"name":"Butter","qty":40,"unit":"g","category":"Dairy"},{"name":"Whole milk","qty":80,"unit":"ml","category":"Dairy"},{"name":"Fresh parsley","qty":0.5,"unit":"bunch","category":"Produce"}]'::jsonb, '["Boil the potatoes until tender, then mash with butter, warm milk and salt.","Brown the beef hard in a wide pan; add chopped onion and carrots and soften.","Stir in passata and stock and simmer 15 minutes into a thick gravy. Fold in the peas.","Tip into a baking dish, cover with mash and rough up the top with a fork. Bake at 200°C / 400°F for 25 minutes until golden. Scatter parsley."]'::jsonb, false, null),
  ('shawarma-bowl', 25, 'Chicken Shawarma Rice Bowl', 'Shawarma-spiced chicken over turmeric rice with chopped salad and a garlic-yogurt drizzle.', 4, 40, 'Middle Eastern', 'Rice and Shine', 'main', 'Family recipe', false, null, true, '[{"name":"Chicken thigh","qty":600,"unit":"g","category":"Protein"},{"name":"Basmati rice","qty":300,"unit":"g","category":"Pantry"},{"name":"Plain yogurt","qty":150,"unit":"g","category":"Dairy"},{"name":"Cucumber","qty":1,"unit":"","category":"Produce"},{"name":"Tomatoes","qty":2,"unit":"","category":"Produce"},{"name":"Shawarma spice mix","qty":2,"unit":"tbsp","category":"Pantry"},{"name":"Garlic","qty":2,"unit":"cloves","category":"Produce"},{"name":"Turmeric","qty":0.5,"unit":"tsp","category":"Pantry"}]'::jsonb, '["Marinate chicken in half the yogurt and the shawarma spices for 30 minutes.","Cook the rice with turmeric.","Grill the chicken until charred at the edges; rest, then slice.","Build bowls with rice, chicken, chopped cucumber and tomato, and garlic-yogurt drizzle."]'::jsonb, false, null),
  ('poha', 26, 'Kanda Poha', 'Flattened rice tossed with onion, peanuts and curry leaves, Maharashtra''s five-star fifteen-minute breakfast.', 3, 15, 'Indian', 'The Breakfast Table', 'breakfast', 'Family recipe', false, null, true, '[{"name":"Thick poha (flattened rice)","qty":250,"unit":"g","category":"Pantry"},{"name":"Yellow onion","qty":1,"unit":"","category":"Produce"},{"name":"Peanuts","qty":40,"unit":"g","category":"Pantry"},{"name":"Curry leaves","qty":8,"unit":"","category":"Produce"},{"name":"Mustard seeds","qty":1,"unit":"tsp","category":"Pantry"},{"name":"Lemon","qty":0.5,"unit":"","category":"Produce"},{"name":"Turmeric","qty":0.5,"unit":"tsp","category":"Pantry"}]'::jsonb, '["Rinse the poha in a colander and let it soften for 5 minutes. Never soak it.","Fry peanuts until crisp; set aside.","Temper mustard seeds and curry leaves, soften the onion, add turmeric and poha.","Toss for 2 minutes, finish with peanuts and lemon."]'::jsonb, false, null),
  ('med-bass', 27, 'Mediterranean Baked Bass', 'Sea bass baked on tomatoes and olives with lemon and herbs. One tray, very little washing up.', 4, 35, 'Mediterranean', 'Fish Fryday', 'main', 'Family recipe', false, null, true, '[{"name":"Sea bass fillets","qty":4,"unit":"","category":"Protein"},{"name":"Cherry tomatoes","qty":300,"unit":"g","category":"Produce"},{"name":"Kalamata olives","qty":80,"unit":"g","category":"Pantry"},{"name":"Lemon","qty":1,"unit":"","category":"Produce"},{"name":"Fresh parsley","qty":0.5,"unit":"bunch","category":"Produce"}]'::jsonb, '["Heat the oven to 200°C / 400°F.","Scatter tomatoes and olives in a tray with olive oil and salt.","Lay the bass on top, skin side up, with lemon slices.","Bake 15–18 minutes and finish with parsley."]'::jsonb, true, 'Saved from a voice note. The note says to use olive oil and salt but not how much, so no amounts are listed rather than guessed. The recipe links back to its source and can be completed later.'),
  ('pav-bhaji', 28, 'Pav Bhaji', 'Mumbai''s mashed-vegetable curry, heavy on the butter, served with soft toasted pav and a wedge of lemon.', 5, 45, 'Indian', 'Veggie Vibes', 'main', 'Family recipe', false, null, false, '[{"name":"Yukon Gold potatoes","qty":400,"unit":"g","category":"Produce"},{"name":"Cauliflower","qty":200,"unit":"g","category":"Produce"},{"name":"Green peas","qty":100,"unit":"g","category":"Produce"},{"name":"Tomatoes","qty":3,"unit":"","category":"Produce"},{"name":"Butter","qty":60,"unit":"g","category":"Dairy"},{"name":"Pav bhaji masala","qty":2.5,"unit":"tbsp","category":"Pantry"},{"name":"Pav (soft rolls)","qty":8,"unit":"","category":"Bakery"},{"name":"Red onion","qty":1,"unit":"","category":"Produce"}]'::jsonb, '["Boil potatoes, cauliflower and peas until completely soft.","Soften onion in butter, add tomatoes and pav bhaji masala.","Add the vegetables and mash everything together in the pan, loosening with their cooking water.","Serve bubbling with buttered pav, red onion and lemon."]'::jsonb, false, null);
insert into public.sample_meals (day_offset, slot, recipe_key, servings) values
  (0, 'main', 'butter-chicken', 4),
  (0, 'salad', 'cucumber-raita', 4),
  (1, 'main', 'spaghetti-pomodoro', 4),
  (1, 'salad', 'greek-salad', 4),
  (2, 'main', 'kebab-platter', 4),
  (2, 'salad', 'cucumber-raita', 4),
  (3, 'main', 'dal-tadka', 4),
  (4, 'main', 'fish-tacos', 4),
  (4, 'salad', 'cucumber-raita', 4),
  (5, 'breakfast', 'masala-dosa', 4),
  (5, 'main', 'chicken-biryani', 6),
  (6, 'breakfast', 'poha', 3),
  (7, 'main', 'shawarma-bowl', 4),
  (7, 'salad', 'cucumber-raita', 4),
  (8, 'main', 'lauki-curry', 4),
  (9, 'main', 'rogan-josh', 6),
  (10, 'main', 'smash-burgers', 4),
  (11, 'main', 'med-bass', 4),
  (11, 'salad', 'cucumber-raita', 4),
  (12, 'breakfast', 'masala-dosa', 4),
  (12, 'main', 'pav-bhaji', 5),
  (13, 'breakfast', 'poha', 3),
  (13, 'main', 'mutton-kofta', 4),
  (14, 'main', 'bbq-chicken', 4),
  (14, 'salad', 'cobb-salad', 4),
  (15, 'main', 'ratatouille', 4),
  (17, 'main', 'chicken-biryani', 6),
  (17, 'salad', 'cucumber-raita', 6),
  (18, 'main', 'tandoori-tikka', 4),
  (19, 'breakfast', 'buttermilk-pancakes', 4),
  (19, 'main', 'cottage-pie', 6),
  (20, 'main', 'chicken-paella', 4),
  (20, 'salad', 'greek-salad', 4),
  (24, 'main', 'butter-chicken', 4),
  (24, 'salad', 'cucumber-raita', 4);

-- Three past weeks, for the purchase history.
insert into public.sample_meals (day_offset, slot, recipe_key, servings) values
  (-21, 'main', 'butter-chicken', 4), (-21, 'salad', 'cucumber-raita', 4),
  (-19, 'main', 'dal-tadka', 4),
  (-17, 'main', 'fish-tacos', 4), (-17, 'salad', 'cucumber-raita', 4),
  (-14, 'main', 'kebab-platter', 4),
  (-12, 'breakfast', 'poha', 3),
  (-9, 'main', 'chicken-biryani', 6), (-9, 'salad', 'cucumber-raita', 6),
  (-6, 'main', 'rogan-josh', 6),
  (-4, 'main', 'lauki-curry', 4),
  (-2, 'breakfast', 'masala-dosa', 4), (-2, 'main', 'samosa-chaat', 4);
insert into public.sample_finished_weeks (week_offset, finished_offset) values (-3, 5), (-2, 4), (-1, 6);

-- ---------------------------------------------------------------------------------------------
-- Fill (or refill) a guest's planner with the sample meals and the finished past lists.
-- Internal: only the two actions below call it.
-- ---------------------------------------------------------------------------------------------
create function public.fill_sample_planner(guest uuid, fam uuid, local_today date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  planner uuid;
  monday date := local_today - ((extract(isodow from local_today)::int) - 1);
begin
  select pm.planner_id into planner from public.planner_members pm where pm.user_id = guest;
  delete from public.planned_meals where planner_id = planner;
  delete from public.grocery_marks where planner_id = planner;
  if not exists (select 1 from public.planner_members where planner_id = planner and placeholder_name = 'Ryan') then
    insert into public.planner_members (planner_id, placeholder_name) values (planner, 'Ryan');
  end if;

  insert into public.planned_meals (planner_id, day, slot, recipe_id, servings, added_by)
  select planner, monday + m.day_offset, m.slot, r.id, m.servings, guest
  from public.sample_meals m
  join public.recipes r on r.family_id = fam and r.sample_key = m.recipe_key;

  -- Every item on each finished past list is ticked, on the day the list was finished.
  insert into public.grocery_marks (planner_id, week_start, item_key, done, updated_at)
  select distinct on (wk, item_key) planner, wk, item_key, true, (wk + f.finished_offset) + time '18:30'
  from (
    select monday + (fw.week_offset * 7) as wk, fw.week_offset,
           (i ->> 'name') || '|' || case when r.incomplete then 'noqty' else coalesce(i ->> 'unit', '') end as item_key
    from public.sample_finished_weeks fw
    join public.planned_meals pm on pm.planner_id = planner
      and pm.day between monday + (fw.week_offset * 7) and monday + (fw.week_offset * 7) + 6
    join public.recipes r on r.id = pm.recipe_id
    cross join lateral jsonb_array_elements(r.ingredients) i
  ) items
  join public.sample_finished_weeks f on f.week_offset = items.week_offset;
end;
$$;

-- "Explore as a guest": make this guest's private copy of The Carter Family. Running it again
-- returns the copy they already have. local_today is the guest's own date (from their device).
create function public.start_guest_copy(local_today date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  fam uuid;
begin
  if me is null or not public.is_guest() then raise exception 'Only guests get the sample family.'; end if;
  if local_today not between current_date - 1 and current_date + 1 then raise exception 'Check your device''s date.'; end if;

  select f.id into fam from public.families f
  join public.family_members m on m.family_id = f.id and m.user_id = me
  where f.is_sample limit 1;
  if fam is not null then return fam; end if;

  insert into public.families (name, created_by, is_sample) values ('The Carter Family', me, true) returning id into fam;
  insert into public.family_members (family_id, user_id, role) values (fam, me, 'owner');
  insert into public.family_members (family_id, placeholder_name, role) values (fam, 'Emily', 'member'), (fam, 'Grandma Ruth', 'member');

  insert into public.recipes (family_id, created_by, title, description, servings, minutes, cuisine, collection, meal_type,
    source_label, image_path, image_alt, healthy, ingredients, steps, incomplete, missing_note, sample_key, created_at)
  select fam, me, s.title, s.description, s.servings, s.minutes, s.cuisine, s.collection, s.meal_type,
    s.source_label, case when s.photo then 'sample/' || s.key end, s.image_alt, s.healthy, s.ingredients, s.steps,
    s.incomplete, s.missing_note, s.key, now() + make_interval(secs => s.sort)
  from public.sample_recipes s;

  perform public.fill_sample_planner(me, fam, local_today);
  return fam;
end;
$$;

-- "Reset planner" (guests only): put the sample meals and past lists back as they started.
create function public.reset_guest_planner(local_today date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  fam uuid;
begin
  if me is null or not public.is_guest() then raise exception 'Only guests can reset the sample planner.'; end if;
  if local_today not between current_date - 1 and current_date + 1 then raise exception 'Check your device''s date.'; end if;
  select f.id into fam from public.families f
  join public.family_members m on m.family_id = f.id and m.user_id = me
  where f.is_sample limit 1;
  if fam is null then raise exception 'There is no sample family to reset.'; end if;
  perform public.fill_sample_planner(me, fam, local_today);
end;
$$;

-- Clean-up: delete guests older than 24 hours, then families and planners nobody real is left in.
create function public.cleanup_guests() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from auth.users where is_anonymous and created_at < now() - interval '24 hours';
  delete from public.families f
  where not exists (select 1 from public.family_members m where m.family_id = f.id and m.user_id is not null);
  delete from public.planners p
  where not exists (select 1 from public.planner_members m where m.planner_id = p.id and m.user_id is not null);
end;
$$;

revoke execute on function public.fill_sample_planner(uuid, uuid, date), public.cleanup_guests() from public, anon, authenticated;
revoke execute on function public.start_guest_copy(date), public.reset_guest_planner(date) from public, anon;
grant execute on function public.start_guest_copy(date), public.reset_guest_planner(date) to authenticated;

-- Run the clean-up every hour, at 17 minutes past (pg_cron is built into Supabase).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('cleanup-guests', '17 * * * *', 'select public.cleanup_guests()');
  end if;
end;
$$;
