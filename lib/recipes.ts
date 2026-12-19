// The 28 recipes from the original site, unchanged apart from readable field names.
// Photos live in /images/recipes and are imported so Next.js can size and optimise them.
import type { Recipe } from "./types";
import butterChickenImg from "@/images/recipes/butter-chicken.jpg";
import chickenBiryaniImg from "@/images/recipes/chicken-biryani.jpg";
import smashBurgersImg from "@/images/recipes/smash-burgers.jpg";
import fishTacosImg from "@/images/recipes/fish-tacos.jpg";
import spaghettiPomodoroImg from "@/images/recipes/spaghetti-pomodoro.jpg";
import roganJoshImg from "@/images/recipes/rogan-josh.jpg";
import buttermilkPancakesImg from "@/images/recipes/buttermilk-pancakes.jpg";
import greekSaladImg from "@/images/recipes/greek-salad.jpg";
import samosaChaatImg from "@/images/recipes/samosa-chaat.jpg";
import bbqChickenImg from "@/images/recipes/bbq-chicken.jpg";
import cucumberRaitaImg from "@/images/recipes/cucumber-raita.jpg";
import ratatouilleImg from "@/images/recipes/ratatouille.jpg";
import kebabPlatterImg from "@/images/recipes/kebab-platter.jpg";
import masalaDosaImg from "@/images/recipes/masala-dosa.jpg";
import cobbSaladImg from "@/images/recipes/cobb-salad.jpg";
import gulabJamunImg from "@/images/recipes/gulab-jamun.jpg";
import chickenPaellaImg from "@/images/recipes/chicken-paella.jpg";
import applePieImg from "@/images/recipes/apple-pie.jpg";
import cottagePieImg from "@/images/recipes/cottage-pie.jpg";

// Shown on the Sea Bass recipe, the one recipe marked incomplete.
const INCOMPLETE_NOTE = {
  heading: "Incomplete: saved from a voice note.",
  detail:
    "The note says to use olive oil and salt but not how much, so no amounts are listed rather than guessed. The recipe links back to its source and can be completed later.",
};

export const RECIPES: Recipe[] = [
 {id:"butter-chicken", title:"Everyday Butter Chicken", collection: "Murgh Magic", cuisine:"Indian", minutes: 45, servings:4, healthy:false, img:butterChickenImg, alt:"Butter chicken with rice and naan",
  description: "A weeknight version of the classic, with tomato, butter and warm spices, finished with yogurt instead of heavy cream.",
  source:"Family recipe",
  ingredients:[
   { name: "Chicken thigh", qty: 700, unit: "g", category: "Protein"},{ name: "Plain yogurt", qty: 200, unit: "g", category: "Dairy"},
   { name: "Tomato passata", qty: 400, unit: "g", category: "Pantry"},{ name: "Butter", qty: 40, unit: "g", category: "Dairy"},
   { name: "Yellow onion", qty: 1, unit: "", category: "Produce"},{ name: "Garlic", qty: 4, unit: "cloves", category: "Produce"},
   { name: "Garam masala", qty: 2, unit: "tsp", category: "Pantry"},{ name: "Basmati rice", qty: 300, unit: "g", category: "Pantry"}],
  steps:["Marinate the chicken in yogurt, half the garam masala and salt for at least 20 minutes.","Soften the onion in butter, add garlic and the remaining spices, then the passata. Simmer 10 minutes.","Add the chicken and simmer until cooked through, about 12 minutes.","Rest 5 minutes and serve over basmati rice with naan."]},
 {id:"chicken-biryani", title:"Sunday Chicken Biryani", collection: "Rice and Shine", cuisine:"Indian", minutes: 75, servings:6, healthy:false, img:chickenBiryaniImg, alt:"Chicken biryani with raita",
  description: "Layered saffron rice and spiced chicken, sealed and steamed. The one that fills the house with smell before it fills plates.",
  source:"Family recipe",
  ingredients:[
   { name: "Chicken thigh", qty: 800, unit: "g", category: "Protein"},{ name: "Basmati rice", qty: 500, unit: "g", category: "Pantry"},
   { name: "Plain yogurt", qty: 250, unit: "g", category: "Dairy"},{ name: "Yellow onion", qty: 3, unit: "", category: "Produce"},
   { name: "Saffron", qty: 1, unit: "pinch", category: "Pantry"},{ name: "Biryani masala", qty: 3, unit: "tbsp", category: "Pantry"},
   { name: "Fresh cilantro", qty: 1, unit: "bunch", category: "Produce"},{ name: "Ghee", qty: 2, unit: "tbsp", category: "Dairy"}],
  steps:["Fry the onions until deep golden; set half aside for the top.","Marinate chicken in yogurt and biryani masala for 30 minutes.","Parboil the rice to 70% cooked, then layer rice and chicken in a heavy pot.","Scatter saffron milk, fried onions and cilantro, seal with a lid and steam on low for 25 minutes. Rest 10 before opening."]},
 {id:"smash-burgers", title:"Weeknight Smash Burgers", collection: "Beef and Beyond", cuisine:"American", minutes: 25, servings:4, healthy:false, img:smashBurgersImg, alt:"A double smash burger with lettuce, cheese and pickles in a sesame bun",
  description: "Thin patties smashed hard onto a hot pan for crisp, lacy edges, stacked in toasted buns with pickles and burger sauce.",
  source:"Family recipe",
  ingredients:[
   { name: "Ground beef", qty: 600, unit: "g", category: "Protein"},{ name: "Burger buns", qty: 4, unit: "", category: "Bakery"},
   { name: "Cheese slices", qty: 4, unit: "", category: "Dairy"},{ name: "Iceberg lettuce", qty: 0.5, unit: "head", category: "Produce"},
   { name: "Tomatoes", qty: 1, unit: "", category: "Produce"},{ name: "Red onion", qty: 1, unit: "", category: "Produce"},
   { name: "Pickles", qty: 80, unit: "g", category: "Pantry"},{ name: "Mayonnaise", qty: 4, unit: "tbsp", category: "Pantry"},
   { name: "Ketchup", qty: 2, unit: "tbsp", category: "Pantry"},{ name: "Yellow mustard", qty: 1, unit: "tsp", category: "Pantry"}],
  steps:["Stir the mayonnaise, ketchup and mustard into a burger sauce. Slice the tomato, onion and pickles.","Divide the beef into 8 loose balls. Do not pack them tight.","Smash two balls flat in a ripping-hot dry pan, season, and cook 90 seconds until the edges crisp. Flip, add cheese and stack the patties in pairs.","Toast the buns in the beef fat, then build: sauce, lettuce, patties, tomato, onion and pickles."]},
 {id:"tandoori-tikka", title:"Tandoori Fish Tikka", collection: "Fish Fryday", cuisine:"Indian", minutes: 30, servings:4, healthy:true, img:null, alt:"",
  description: "Firm white fish in a smoky yogurt marinade, grilled until the edges char. Friday's favourite.",
  source:"Family recipe",
  ingredients:[
   { name: "White fish fillets", qty: 600, unit: "g", category: "Protein"},{ name: "Plain yogurt", qty: 150, unit: "g", category: "Dairy"},
   { name: "Lemon", qty: 1, unit: "", category: "Produce"},{ name: "Tandoori masala", qty: 2, unit: "tbsp", category: "Pantry"},
   { name: "Garlic", qty: 3, unit: "cloves", category: "Produce"},{ name: "Fresh cilantro", qty: 0.5, unit: "bunch", category: "Produce"}],
  steps:["Pat the fish dry and salt it for 10 minutes, then wipe off the moisture.","Coat in yogurt, tandoori masala, garlic and lemon juice. Rest 20 minutes.","Grill or broil 4–5 minutes per side until the edges char.","Serve with lemon wedges and cilantro."]},
 {id:"fish-tacos", title:"Grilled Tilapia Fish Tacos", collection: "Fish Fryday", cuisine:"Mexican", minutes: 25, servings:4, healthy:true, img:fishTacosImg, alt:"Grilled fish tacos with cabbage and lime",
  description: "Charred tilapia, crunchy cabbage and a lime-yogurt sauce in warm tortillas. No frying, no fuss.",
  source:"Family recipe",
  ingredients:[
   { name: "Tilapia fillets", qty: 500, unit: "g", category: "Protein"},{ name: "Corn tortillas", qty: 8, unit: "", category: "Bakery"},
   { name: "Red cabbage", qty: 0.5, unit: "head", category: "Produce"},{ name: "Lime", qty: 2, unit: "", category: "Produce"},
   { name: "Plain yogurt", qty: 120, unit: "g", category: "Dairy"},{ name: "Avocado", qty: 1, unit: "", category: "Produce"},
   { name: "Smoked paprika", qty: 1, unit: "tsp", category: "Pantry"}],
  steps:["Season the tilapia with paprika, cumin and salt; grill 3–4 minutes per side.","Stir lime juice and zest into the yogurt for the sauce.","Char the tortillas directly over a flame or in a dry pan.","Fill with fish, cabbage, avocado and sauce."]},
 {id:"spaghetti-pomodoro", title:"Spaghetti al Pomodoro", collection: "Veggie Vibes", cuisine:"Italian", minutes: 30, servings:4, healthy:true, img:spaghettiPomodoroImg, alt:"A bowl of spaghetti in tomato sauce with fresh basil",
  description: "Italy's simplest pasta done properly, with a bright tomato sauce, plenty of garlic and basil torn in at the end. No cream, no fuss.",
  source:"Family recipe",
  ingredients:[
   { name: "Spaghetti", qty: 400, unit: "g", category: "Pantry"},{ name: "Tomato passata", qty: 500, unit: "g", category: "Pantry"},
   { name: "Cherry tomatoes", qty: 200, unit: "g", category: "Produce"},{ name: "Garlic", qty: 4, unit: "cloves", category: "Produce"},
   { name: "Olive oil", qty: 3, unit: "tbsp", category: "Pantry"},{ name: "Fresh basil", qty: 1, unit: "bunch", category: "Produce"},
   { name: "Chilli flakes", qty: 0.5, unit: "tsp", category: "Pantry"}],
  steps:["Cook the spaghetti in well-salted water until just shy of done. Save a mug of the pasta water.","Warm the olive oil with sliced garlic and chilli flakes until fragrant, not browned.","Add the cherry tomatoes and passata; simmer 12 minutes until glossy.","Toss the pasta through the sauce with splashes of pasta water until it clings. Tear in the basil and serve."]},
 {id:"rogan-josh", title:"Slow Mutton Rogan Josh", collection: "Mutton Mania", cuisine:"Indian", minutes: 110, servings:6, healthy:false, img:roganJoshImg, alt:"Mutton rogan josh in a brass bowl",
  description: "Bone-in mutton braised low and slow with browned onions and whole spices until the gravy turns deep red.",
  source:"Family recipe",
  ingredients:[
   { name: "Mutton, bone-in", qty: 900, unit: "g", category: "Protein"},{ name: "Yellow onion", qty: 3, unit: "", category: "Produce"},
   { name: "Tomato passata", qty: 300, unit: "g", category: "Pantry"},{ name: "Plain yogurt", qty: 150, unit: "g", category: "Dairy"},
   { name: "Ginger", qty: 30, unit: "g", category: "Produce"},{ name: "Kashmiri chilli powder", qty: 2, unit: "tsp", category: "Pantry"},
   { name: "Whole cardamom", qty: 6, unit: "pods", category: "Pantry"}],
  steps:["Brown the mutton in batches and set aside.","Cook the onions until dark golden, add ginger, spices and passata.","Return the mutton with yogurt and water; braise covered on low for 90 minutes.","Rest 15 minutes. Serve with rice or naan."]},
 {id:"buttermilk-pancakes", title:"Buttermilk Pancakes with Blueberries", collection: "The Breakfast Table", cuisine:"American", minutes: 20, servings:4, healthy:false, img:buttermilkPancakesImg, alt:"A stack of blueberry pancakes with maple syrup",
  description: "Tall, fluffy American pancakes with blueberries in every bite. The batter should stay lumpy. That is the secret.",
  source:"Family recipe",
  ingredients:[
   { name: "All-purpose flour", qty: 250, unit: "g", category: "Pantry"},{ name: "Baking powder", qty: 2, unit: "tsp", category: "Pantry"},
   { name: "Sugar", qty: 2, unit: "tbsp", category: "Pantry"},{ name: "Buttermilk", qty: 300, unit: "ml", category: "Dairy"},
   { name: "Eggs", qty: 2, unit: "", category: "Dairy"},{ name: "Butter", qty: 40, unit: "g", category: "Dairy"},
   { name: "Blueberries", qty: 150, unit: "g", category: "Produce"},{ name: "Maple syrup", qty: 4, unit: "tbsp", category: "Pantry"}],
  steps:["Whisk the flour, baking powder, sugar and a pinch of salt in a big bowl.","Whisk buttermilk, eggs and melted butter separately, then fold into the dry mix until just combined. Rest 5 minutes.","Ladle batter into a buttered pan over medium heat, scatter blueberries on top, and flip when bubbles cover the surface.","Stack high with more butter and maple syrup."]},
 {id:"mutton-kofta", title:"Mutton Kofta in Tomato Gravy", collection: "Mutton Mania", cuisine:"Pakistani", minutes: 55, servings:4, healthy:false, img:null, alt:"",
  description: "Hand-rolled spiced koftas simmered (never boiled hard) in a silky tomato and onion gravy.",
  source:"Family recipe",
  ingredients:[
   { name: "Ground mutton", qty: 500, unit: "g", category: "Protein"},{ name: "Yellow onion", qty: 2, unit: "", category: "Produce"},
   { name: "Tomato passata", qty: 350, unit: "g", category: "Pantry"},{ name: "Green chillies", qty: 2, unit: "", category: "Produce"},
   { name: "Fresh cilantro", qty: 0.5, unit: "bunch", category: "Produce"},{ name: "Garam masala", qty: 1.5, unit: "tsp", category: "Pantry"},
   { name: "Plain yogurt", qty: 100, unit: "g", category: "Dairy"}],
  steps:["Blitz onion, chillies and cilantro; mix half into the mutton with salt and garam masala.","Roll into walnut-sized koftas and chill 20 minutes.","Make the gravy with the remaining onion mix, passata and yogurt.","Lower the koftas in gently and simmer 20 minutes without stirring hard."]},
 {id:"greek-salad", title:"Greek Village Salad", collection: "Crunchy and Fresh", cuisine:"Greek", minutes: 15, servings:4, healthy:true, img:greekSaladImg, alt:"Greek salad with feta, olives, cucumber and tomatoes",
  description: "Chunky tomatoes and cucumber, olives and a slab of feta under olive oil and oregano. Chop big, dress simply.",
  source:"Family recipe",
  ingredients:[
   { name: "Tomatoes", qty: 3, unit: "", category: "Produce"},{ name: "Cucumber", qty: 1, unit: "", category: "Produce"},
   { name: "Red onion", qty: 1, unit: "", category: "Produce"},{ name: "Kalamata olives", qty: 100, unit: "g", category: "Pantry"},
   { name: "Feta cheese", qty: 150, unit: "g", category: "Dairy"},{ name: "Olive oil", qty: 3, unit: "tbsp", category: "Pantry"},
   { name: "Lemon", qty: 0.5, unit: "", category: "Produce"},{ name: "Dried oregano", qty: 1, unit: "tsp", category: "Pantry"}],
  steps:["Cut the tomatoes and cucumber into big chunks and slice the onion thin.","Salt the onion for 5 minutes, then rinse and drain to take off the bite.","Tumble everything with the olives, olive oil and lemon juice.","Lay the feta on top in slabs, dust with oregano, and let everyone break it up at the table."]},
 {id:"samosa-chaat", title:"Samosa Chaat", collection: "Chaat and Chutney", cuisine:"Indian", minutes: 20, servings:4, healthy:false, img:samosaChaatImg, alt:"Samosa chaat with yogurt, chutneys and sev",
  description: "Crushed samosas under spiced chickpeas, whipped yogurt, two chutneys and a snowfall of sev.",
  source:"Family recipe",
  ingredients:[
   { name: "Vegetable samosas", qty: 4, unit: "", category: "Bakery"},{ name: "Chickpeas, canned", qty: 400, unit: "g", category: "Pantry"},
   { name: "Plain yogurt", qty: 200, unit: "g", category: "Dairy"},{ name: "Tamarind chutney", qty: 4, unit: "tbsp", category: "Pantry"},
   { name: "Mint chutney", qty: 3, unit: "tbsp", category: "Pantry"},{ name: "Red onion", qty: 1, unit: "", category: "Produce"},
   { name: "Sev", qty: 40, unit: "g", category: "Pantry"}],
  steps:["Warm the samosas until crisp and break each into 3–4 pieces.","Season the chickpeas with chaat masala and a little of their liquid; warm through.","Layer samosa pieces, chickpeas and whipped salted yogurt.","Finish with both chutneys, red onion and sev. Eat immediately."]},
 {id:"bbq-chicken", title:"BBQ Grilled Chicken and Corn", collection: "Murgh Magic", cuisine:"American", minutes: 40, servings:4, healthy:true, img:bbqChickenImg, alt:"Barbecue glazed grilled chicken thighs with corn on the cob",
  description: "Smoky-sweet glazed chicken thighs with charred corn. The sauce goes on at the end so it caramelises instead of burning.",
  source:"Family recipe",
  ingredients:[
   { name: "Chicken thigh", qty: 800, unit: "g", category: "Protein"},{ name: "BBQ sauce", qty: 180, unit: "ml", category: "Pantry"},
   { name: "Smoked paprika", qty: 2, unit: "tsp", category: "Pantry"},{ name: "Garlic powder", qty: 1, unit: "tsp", category: "Pantry"},
   { name: "Brown sugar", qty: 1, unit: "tbsp", category: "Pantry"},{ name: "Apple cider vinegar", qty: 1, unit: "tbsp", category: "Pantry"},
   { name: "Corn on the cob", qty: 4, unit: "", category: "Produce"}],
  steps:["Rub the chicken with paprika, garlic powder, brown sugar and salt. Rest 20 minutes if you have time.","Grill over medium-high heat for 6–7 minutes per side, until nearly cooked through.","Stir the vinegar into the BBQ sauce, brush it over the chicken and grill 2 more minutes per side until sticky and charred at the edges.","Char the corn alongside, rest the chicken 5 minutes, and serve with extra sauce."]},
 {id:"cucumber-raita", title:"Cucumber Raita", collection: "Crunchy and Fresh", cuisine:"Indian", minutes: 10, servings:4, healthy:true, img:cucumberRaitaImg, alt:"Cucumber raita with mint",
  description: "The cool counterweight to every spicy main: grated cucumber folded into yogurt with roasted cumin.",
  source:"Family recipe",
  ingredients:[
   { name: "Cucumber", qty: 1, unit: "", category: "Produce"},{ name: "Plain yogurt", qty: 300, unit: "g", category: "Dairy"},
   { name: "Roasted cumin powder", qty: 0.5, unit: "tsp", category: "Pantry"},{ name: "Fresh mint", qty: 8, unit: "leaves", category: "Produce"}],
  steps:["Grate the cucumber, salt lightly and squeeze out the water after 5 minutes.","Whisk the yogurt until smooth.","Fold in cucumber, cumin and chopped mint. Chill until serving."]},
 {id:"ratatouille", title:"French Ratatouille", collection: "Veggie Vibes", cuisine:"French", minutes: 60, servings:4, healthy:true, img:ratatouilleImg, alt:"Ratatouille with layered eggplant, zucchini and tomato in a baking dish",
  description: "Provence on a plate, with eggplant, zucchini and peppers baked slowly over a garlicky tomato base until silky.",
  source:"Family recipe",
  ingredients:[
   { name: "Eggplant", qty: 1, unit: "", category: "Produce"},{ name: "Zucchini", qty: 2, unit: "", category: "Produce"},
   { name: "Bell peppers", qty: 2, unit: "", category: "Produce"},{ name: "Tomatoes", qty: 4, unit: "", category: "Produce"},
   { name: "Yellow onion", qty: 1, unit: "", category: "Produce"},{ name: "Garlic", qty: 4, unit: "cloves", category: "Produce"},
   { name: "Olive oil", qty: 4, unit: "tbsp", category: "Pantry"},{ name: "Herbes de Provence", qty: 2, unit: "tsp", category: "Pantry"},
   { name: "Fresh basil", qty: 0.5, unit: "bunch", category: "Produce"}],
  steps:["Heat the oven to 180°C / 350°F. Soften the onion and one chopped pepper in olive oil, add garlic and two chopped tomatoes, and simmer into a sauce.","Slice the eggplant, zucchini and remaining tomatoes into thin rounds.","Spread the sauce in a baking dish and layer the vegetable rounds over it in overlapping rows. Drizzle with olive oil, herbs and salt.","Cover and bake 35 minutes, then uncover for 10 more until tender and glossy. Finish with basil."]},
 {id:"kebab-platter", title:"Chicken Seekh Kebabs", collection: "Small Plates", cuisine:"Pakistani", minutes: 35, servings:4, healthy:true, img:kebabPlatterImg, alt:"Grilled chicken seekh kebabs with salads and dips",
  description: "Hand-shaped kebabs with green chilli and coriander, grilled and rested under foil with a squeeze of lemon.",
  source:"Family recipe",
  ingredients:[
   { name: "Ground chicken", qty: 600, unit: "g", category: "Protein"},{ name: "Yellow onion", qty: 1, unit: "", category: "Produce"},
   { name: "Green chillies", qty: 3, unit: "", category: "Produce"},{ name: "Fresh cilantro", qty: 1, unit: "bunch", category: "Produce"},
   { name: "Ginger", qty: 20, unit: "g", category: "Produce"},{ name: "Lemon", qty: 1, unit: "", category: "Produce"},
   { name: "Seekh kebab spice mix", qty: 2, unit: "tbsp", category: "Pantry"}],
  steps:["Squeeze the grated onion dry, then mix everything and knead for 2 minutes.","Chill 30 minutes, then shape onto skewers with wet hands.","Grill, turning often, for 10–12 minutes until charred at the edges.","Rest under foil 5 minutes and finish with lemon."]},
 {id:"masala-dosa", title:"Masala Dosa with Potato Filling", collection: "The Breakfast Table", cuisine:"Indian", minutes: 40, servings:4, healthy:true, img:masalaDosaImg, alt:"Masala dosa with sambar and coconut chutney",
  description: "Crisp fermented crepes around turmeric potatoes, with sambar and chutney. Weekend breakfast, worth the wait.",
  source:"Family recipe",
  ingredients:[
   { name: "Dosa batter", qty: 500, unit: "g", category: "Pantry"},{ name: "Yukon Gold potatoes", qty: 500, unit: "g", category: "Produce"},
   { name: "Yellow onion", qty: 1, unit: "", category: "Produce"},{ name: "Mustard seeds", qty: 1, unit: "tsp", category: "Pantry"},
   { name: "Curry leaves", qty: 10, unit: "", category: "Produce"},{ name: "Turmeric", qty: 0.5, unit: "tsp", category: "Pantry"},
   { name: "Toor dal (for sambar)", qty: 150, unit: "g", category: "Pantry"}],
  steps:["Boil and roughly crush the potatoes.","Temper mustard seeds and curry leaves, soften the onion, add turmeric and potatoes.","Spread batter thin on a hot tawa, drizzle oil and cook until crisp.","Fill, fold and serve with sambar and chutney."]},
 {id:"cobb-salad", title:"Grilled Chicken Cobb Salad", collection: "Crunchy and Fresh", cuisine:"American", minutes: 25, servings:4, healthy:true, img:cobbSaladImg, alt:"Cobb salad with grilled chicken, egg, avocado and tomatoes in rows",
  description: "The American classic in neat rows: grilled chicken, egg, avocado and tomato over crunchy lettuce with a lemon-mustard dressing.",
  source:"Family recipe",
  ingredients:[
   { name: "Chicken breast", qty: 400, unit: "g", category: "Protein"},{ name: "Romaine lettuce", qty: 1, unit: "head", category: "Produce"},
   { name: "Eggs", qty: 4, unit: "", category: "Dairy"},{ name: "Avocado", qty: 1, unit: "", category: "Produce"},
   { name: "Cherry tomatoes", qty: 200, unit: "g", category: "Produce"},{ name: "Cucumber", qty: 1, unit: "", category: "Produce"},
   { name: "Mayonnaise", qty: 3, unit: "tbsp", category: "Pantry"},{ name: "Lemon", qty: 1, unit: "", category: "Produce"},
   { name: "Dijon mustard", qty: 1, unit: "tsp", category: "Pantry"}],
  steps:["Season and grill the chicken 5–6 minutes per side; rest, then slice.","Boil the eggs for 9 minutes, cool in cold water and quarter them.","Whisk mayonnaise, lemon juice, mustard and a splash of water into a pourable dressing.","Arrange lettuce in a wide bowl and lay chicken, egg, avocado, tomatoes and cucumber over it in rows. Dress at the table."]},
 {id:"gulab-jamun", title:"Gulab Jamun", collection: "Something Sweet", cuisine:"Indian", minutes: 50, servings:6, healthy:false, img:gulabJamunImg, alt:"Gulab jamun in syrup with pistachio",
  description: "Soft milk dumplings soaked in cardamom-rose syrup. Make them a day ahead. They only get better.",
  source:"Family recipe",
  ingredients:[
   { name: "Milk powder", qty: 200, unit: "g", category: "Pantry"},{ name: "All-purpose flour", qty: 60, unit: "g", category: "Pantry"},
   { name: "Sugar", qty: 300, unit: "g", category: "Pantry"},{ name: "Whole milk", qty: 80, unit: "ml", category: "Dairy"},
   { name: "Ghee", qty: 2, unit: "tbsp", category: "Dairy"},{ name: "Cardamom", qty: 4, unit: "pods", category: "Pantry"},
   { name: "Pistachios", qty: 20, unit: "g", category: "Pantry"}],
  steps:["Make a soft dough from milk powder, flour, ghee and just enough milk. Rest 10 minutes.","Roll crack-free balls with greased palms.","Fry on medium-low, turning constantly, until deep golden.","Soak in warm cardamom syrup for at least 2 hours. Top with pistachios."]},
 {id:"chicken-paella", title:"Spanish Chicken Paella", collection: "Rice and Shine", cuisine:"Spanish", minutes: 55, servings:4, healthy:true, img:chickenPaellaImg, alt:"Chicken paella with saffron rice, peas and peppers in a wide pan",
  description: "Saffron rice cooked undisturbed in a wide pan so the bottom crisps, with chicken, peppers and peas, finished with lemon.",
  source:"Family recipe",
  ingredients:[
   { name: "Chicken thigh", qty: 700, unit: "g", category: "Protein"},{ name: "Paella rice", qty: 320, unit: "g", category: "Pantry"},
   { name: "Bell peppers", qty: 2, unit: "", category: "Produce"},{ name: "Green peas", qty: 150, unit: "g", category: "Produce"},
   { name: "Tomato passata", qty: 200, unit: "g", category: "Pantry"},{ name: "Chicken stock", qty: 900, unit: "ml", category: "Pantry"},
   { name: "Smoked paprika", qty: 2, unit: "tsp", category: "Pantry"},{ name: "Saffron", qty: 1, unit: "pinch", category: "Pantry"},
   { name: "Garlic", qty: 4, unit: "cloves", category: "Produce"},{ name: "Olive oil", qty: 3, unit: "tbsp", category: "Pantry"},
   { name: "Lemon", qty: 1, unit: "", category: "Produce"}],
  steps:["Brown the chicken well in olive oil in a wide pan; set aside.","Soften the peppers and garlic, stir in paprika and passata, and cook down for 5 minutes.","Add the rice, hot stock and saffron. Nestle the chicken back in and simmer without stirring for 18 minutes.","Scatter the peas, cook 5 more minutes until the liquid is absorbed, then rest off the heat under a cloth for 5 minutes. Serve with lemon wedges."]},
 {id:"lauki-curry", title:"Lauki (Bottle Gourd) Curry", collection: "Veggie Vibes", cuisine:"Indian", minutes: 30, servings:4, healthy:true, img:null, alt:"",
  description: "A light, home-style bottle gourd curry with tomato and cumin, the kind of everyday sabzi that never gets written down.",
  source:"Family recipe",
  ingredients:[
   { name: "Bottle gourd (lauki)", qty: 1, unit: "", category: "Produce"},{ name: "Tomatoes", qty: 2, unit: "", category: "Produce"},
   { name: "Yellow onion", qty: 1, unit: "", category: "Produce"},{ name: "Cumin seeds", qty: 1, unit: "tsp", category: "Pantry"},
   { name: "Turmeric", qty: 0.5, unit: "tsp", category: "Pantry"},{ name: "Fresh cilantro", qty: 0.5, unit: "bunch", category: "Produce"}],
  steps:["Temper cumin seeds, then soften the onion.","Add tomatoes and spices; cook until the oil glistens at the edges.","Add peeled, cubed lauki and a splash of water. Cover and simmer 15 minutes.","Finish with cilantro. Serve with rotis or rice."]},
 {id:"dal-tadka", title:"Yellow Dal Tadka", collection: "Veggie Vibes", cuisine:"Indian", minutes: 35, servings:4, healthy:true, img:null, alt:"",
  description: "Comfort in a bowl: soft toor dal under a sizzling garlic and dried chilli tempering.",
  source:"Family recipe",
  ingredients:[
   { name: "Toor dal", qty: 250, unit: "g", category: "Pantry"},{ name: "Garlic", qty: 5, unit: "cloves", category: "Produce"},
   { name: "Dried red chillies", qty: 2, unit: "", category: "Pantry"},{ name: "Ghee", qty: 1.5, unit: "tbsp", category: "Dairy"},
   { name: "Turmeric", qty: 0.5, unit: "tsp", category: "Pantry"},{ name: "Lemon", qty: 0.5, unit: "", category: "Produce"}],
  steps:["Pressure-cook or simmer the dal with turmeric until completely soft; whisk smooth.","Heat ghee and fry garlic and chillies until the garlic is golden.","Pour the sizzling tadka over the dal and cover for 2 minutes.","Add lemon juice and salt to taste."]},
 {id:"apple-pie", title:"Classic Apple Pie", collection: "Something Sweet", cuisine:"American", minutes: 75, servings:8, healthy:false, img:applePieImg, alt:"A slice of apple pie with a flaky golden crust",
  description: "Cinnamon apples under a flaky, sugar-dusted crust. Let it cool before slicing or the filling will run. Patience pays.",
  source:"Family recipe",
  ingredients:[
   { name: "Apples", qty: 6, unit: "", category: "Produce"},{ name: "All-purpose flour", qty: 300, unit: "g", category: "Pantry"},
   { name: "Butter", qty: 170, unit: "g", category: "Dairy"},{ name: "Sugar", qty: 150, unit: "g", category: "Pantry"},
   { name: "Ground cinnamon", qty: 1.5, unit: "tsp", category: "Pantry"},{ name: "Lemon", qty: 1, unit: "", category: "Produce"},
   { name: "Cornflour", qty: 2, unit: "tbsp", category: "Pantry"},{ name: "Eggs", qty: 1, unit: "", category: "Dairy"}],
  steps:["Rub cold butter into the flour with a pinch of salt, bring together with ice water, and chill the dough 30 minutes.","Toss sliced apples with sugar, cinnamon, lemon juice and cornflour.","Line a pie dish with half the dough, fill with apples, and cover with the rest, crimping the edges. Brush with beaten egg and cut vents.","Bake at 200°C / 400°F for 20 minutes, then 180°C / 350°F for 35 more, until deep golden and bubbling. Cool at least an hour."]},
 {id:"beef-chilli", title:"Dry Beef Chilli Fry", collection: "Beef and Beyond", cuisine:"Indo-Chinese", minutes: 30, servings:4, healthy:false, img:null, alt:"",
  description: "Strips of beef flash-fried with peppers, soy and green chillies. Serve over plain rice and let the sauce do the talking.",
  source:"Family recipe",
  ingredients:[
   { name: "Beef strips", qty: 500, unit: "g", category: "Protein"},{ name: "Bell peppers", qty: 2, unit: "", category: "Produce"},
   { name: "Soy sauce", qty: 3, unit: "tbsp", category: "Pantry"},{ name: "Green chillies", qty: 3, unit: "", category: "Produce"},
   { name: "Garlic", qty: 4, unit: "cloves", category: "Produce"},{ name: "Cornflour", qty: 1, unit: "tbsp", category: "Pantry"},
   { name: "Spring onions", qty: 3, unit: "", category: "Produce"}],
  steps:["Coat the beef in cornflour, soy and a pinch of sugar.","Sear in a smoking-hot wok in batches; set aside.","Stir-fry peppers, garlic and chillies for 2 minutes.","Return the beef, toss with the remaining soy and spring onions."]},
 {id:"cottage-pie", title:"British Cottage Pie", collection: "Beef and Beyond", cuisine:"British", minutes: 65, servings:6, healthy:false, img:cottagePieImg, alt:"Cottage pie with a golden mashed potato top",
  description: "Beef and vegetables in a rich gravy under fork-ridged mashed potato. Britain's answer to a cold evening.",
  source:"Family recipe",
  ingredients:[
   { name: "Ground beef", qty: 700, unit: "g", category: "Protein"},{ name: "Yukon Gold potatoes", qty: 900, unit: "g", category: "Produce"},
   { name: "Carrots", qty: 3, unit: "", category: "Produce"},{ name: "Yellow onion", qty: 1, unit: "", category: "Produce"},
   { name: "Green peas", qty: 150, unit: "g", category: "Produce"},{ name: "Tomato passata", qty: 200, unit: "g", category: "Pantry"},
   { name: "Beef stock", qty: 300, unit: "ml", category: "Pantry"},{ name: "Butter", qty: 40, unit: "g", category: "Dairy"},
   { name: "Whole milk", qty: 80, unit: "ml", category: "Dairy"},{ name: "Fresh parsley", qty: 0.5, unit: "bunch", category: "Produce"}],
  steps:["Boil the potatoes until tender, then mash with butter, warm milk and salt.","Brown the beef hard in a wide pan; add chopped onion and carrots and soften.","Stir in passata and stock and simmer 15 minutes into a thick gravy. Fold in the peas.","Tip into a baking dish, cover with mash and rough up the top with a fork. Bake at 200°C / 400°F for 25 minutes until golden. Scatter parsley."]},
 {id:"shawarma-bowl", title:"Chicken Shawarma Rice Bowl", collection: "Rice and Shine", cuisine:"Middle Eastern", minutes: 40, servings:4, healthy:true, img:null, alt:"",
  description: "Shawarma-spiced chicken over turmeric rice with chopped salad and a garlic-yogurt drizzle.",
  source:"Family recipe",
  ingredients:[
   { name: "Chicken thigh", qty: 600, unit: "g", category: "Protein"},{ name: "Basmati rice", qty: 300, unit: "g", category: "Pantry"},
   { name: "Plain yogurt", qty: 150, unit: "g", category: "Dairy"},{ name: "Cucumber", qty: 1, unit: "", category: "Produce"},
   { name: "Tomatoes", qty: 2, unit: "", category: "Produce"},{ name: "Shawarma spice mix", qty: 2, unit: "tbsp", category: "Pantry"},
   { name: "Garlic", qty: 2, unit: "cloves", category: "Produce"},{ name: "Turmeric", qty: 0.5, unit: "tsp", category: "Pantry"}],
  steps:["Marinate chicken in half the yogurt and the shawarma spices for 30 minutes.","Cook the rice with turmeric.","Grill the chicken until charred at the edges; rest, then slice.","Build bowls with rice, chicken, chopped cucumber and tomato, and garlic-yogurt drizzle."]},
 {id:"poha", title:"Kanda Poha", collection: "The Breakfast Table", cuisine:"Indian", minutes: 15, servings:3, healthy:true, img:null, alt:"",
  description: "Flattened rice tossed with onion, peanuts and curry leaves, Maharashtra's five-star fifteen-minute breakfast.",
  source:"Family recipe",
  ingredients:[
   { name: "Thick poha (flattened rice)", qty: 250, unit: "g", category: "Pantry"},{ name: "Yellow onion", qty: 1, unit: "", category: "Produce"},
   { name: "Peanuts", qty: 40, unit: "g", category: "Pantry"},{ name: "Curry leaves", qty: 8, unit: "", category: "Produce"},
   { name: "Mustard seeds", qty: 1, unit: "tsp", category: "Pantry"},{ name: "Lemon", qty: 0.5, unit: "", category: "Produce"},
   { name: "Turmeric", qty: 0.5, unit: "tsp", category: "Pantry"}],
  steps:["Rinse the poha in a colander and let it soften for 5 minutes. Never soak it.","Fry peanuts until crisp; set aside.","Temper mustard seeds and curry leaves, soften the onion, add turmeric and poha.","Toss for 2 minutes, finish with peanuts and lemon."]},
 {id:"med-bass", title:"Mediterranean Baked Bass", collection: "Fish Fryday", cuisine:"Mediterranean", minutes: 35, servings:4, healthy:true, img:null, alt:"",
  description: "Sea bass baked on tomatoes and olives with lemon and herbs. One tray, very little washing up.",
  source:"Family recipe", incomplete:true,
  incompleteNote:INCOMPLETE_NOTE,
  ingredients:[
   { name: "Sea bass fillets", qty: 4, unit: "", category: "Protein"},{ name: "Cherry tomatoes", qty: 300, unit: "g", category: "Produce"},
   { name: "Kalamata olives", qty: 80, unit: "g", category: "Pantry"},{ name: "Lemon", qty: 1, unit: "", category: "Produce"},
   { name: "Fresh parsley", qty: 0.5, unit: "bunch", category: "Produce"}],
  steps:["Heat the oven to 200°C / 400°F.","Scatter tomatoes and olives in a tray with olive oil and salt.","Lay the bass on top, skin side up, with lemon slices.","Bake 15–18 minutes and finish with parsley."]},
 {id:"pav-bhaji", title:"Pav Bhaji", collection: "Veggie Vibes", cuisine:"Indian", minutes: 45, servings:5, healthy:false, img:null, alt:"",
  description: "Mumbai's mashed-vegetable curry, heavy on the butter, served with soft toasted pav and a wedge of lemon.",
  source:"Family recipe",
  ingredients:[
   { name: "Yukon Gold potatoes", qty: 400, unit: "g", category: "Produce"},{ name: "Cauliflower", qty: 200, unit: "g", category: "Produce"},
   { name: "Green peas", qty: 100, unit: "g", category: "Produce"},{ name: "Tomatoes", qty: 3, unit: "", category: "Produce"},
   { name: "Butter", qty: 60, unit: "g", category: "Dairy"},{ name: "Pav bhaji masala", qty: 2.5, unit: "tbsp", category: "Pantry"},
   { name: "Pav (soft rolls)", qty: 8, unit: "", category: "Bakery"},{ name: "Red onion", qty: 1, unit: "", category: "Produce"}],
  steps:["Boil potatoes, cauliflower and peas until completely soft.","Soften onion in butter, add tomatoes and pav bhaji masala.","Add the vegetables and mash everything together in the pan, loosening with their cooking water.","Serve bubbling with buttered pav, red onion and lemon."]}
];
