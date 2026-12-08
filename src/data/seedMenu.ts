import type { MenuItem } from '../types/menu';

const IMG = {
  burger: '/src/assets/images/dish_coco_burger_1795014901873.jpg',
  teriyaki: '/src/assets/images/dish_pineapple_teriyaki_1795014901898.jpg',
  steak: '/src/assets/images/dish_truffle_steak_1795014902406.jpg',
  seafoodRisotto: '/src/assets/images/dish_seafood_risotto_1795014902674.jpg',
  salmon: '/src/assets/images/dish_salmon_platter_1795014903242.jpg',
  alfredo: '/src/assets/images/dish_chicken_alfredo_1795014904002.jpg',
  appetizer: '/src/assets/images/dish_appetizer_combo_1795014903696.jpg',
  salad: '/src/assets/images/dish_gourmet_salad_1795014904267.jpg',
  soup: '/src/assets/images/dish_creamy_soup_1795014905008.jpg',
  dessert: '/src/assets/images/dish_lava_chocolate_1795014907308.jpg',
  beverages: '/src/assets/images/dish_beverages_cafe_1795014905939.jpg',
} as const;

export const SEED_MENU_ITEMS: MenuItem[] = [
  // Burgers & Rolls
  {
    id: 'way-signature-burger',
    name: 'The Way Signature Burger',
    description:
      'Perfect smash burger seasoned to perfection with two double patties topped with melted American cheese, lettuce and tomatoes, our special signature sauce, pickles, and sliced onions inside a soft brioche bun. Served with golden waffle fries topped with parmesan cheese.',
    price: 370.5,
    category: 'Burgers & Rolls',
    imageUrl: IMG.burger,
    isHighlight: true,
  },
  {
    id: 'truffle-burger',
    name: 'Truffle Burger',
    description:
      'A burger made with two juicy double patties, double melted American cheese, rich crispy fries, and Parmesan cheese, all served in a soft brioche bun.',
    price: 399.0,
    category: 'Burgers & Rolls',
    imageUrl: IMG.burger,
  },
  {
    id: 'molten-burger',
    name: 'Molten Burger',
    description:
      'Our burger bun covered in Emmental and Cheddar cheese topped by cocktail sauce, crispy onion, and beef served with fries.',
    price: 422.0,
    category: 'Burgers & Rolls',
    imageUrl: IMG.burger,
  },
  {
    id: 'fried-chicken-burger',
    name: 'Fried Chicken Burger',
    description:
      'Buttermilk fried chicken, lettuce, tomato, pickles, and red cheddar cheese, served with french fries and mayo BBQ sauce.',
    price: 365.0,
    category: 'Burgers & Rolls',
    imageUrl: IMG.burger,
  },
  {
    id: 'buffalo-chicken',
    name: 'Buffalo Chicken',
    description:
      'Delicious, juicy chicken in a bold, zesty buffalo sauce, topped with fresh tomatoes and lettuce, all in a soft brioche bun bread and covered with creamy ranch sauce.',
    price: 365.0,
    category: 'Burgers & Rolls',
    imageUrl: IMG.burger,
  },
  {
    id: 'beef-fajita-roll',
    name: 'Beef Fajita Roll',
    description:
      'Tortilla rolls stuffed with beef, mixed bell peppers, olives, and onions, served with chili garlic sauce.',
    price: 365.0,
    category: 'Burgers & Rolls',
    imageUrl: IMG.appetizer,
  },
  {
    id: 'chicken-fajita-roll',
    name: 'Chicken Fajita Roll',
    description:
      'Tortilla wrap with grilled chicken, mixed bell peppers, olives, and onions, served with chili garlic sauce.',
    price: 365.0,
    category: 'Burgers & Rolls',
    imageUrl: IMG.appetizer,
  },

  // Chicken Mains
  {
    id: 'pineapple-teriyaki-chicken',
    name: 'Pineapple Teriyaki Chicken',
    description:
      'Grilled chicken with pineapple slices and teriyaki sauce, served with rice and french fries.',
    price: 421.0,
    category: 'Chicken Mains',
    imageUrl: IMG.teriyaki,
    isHighlight: true,
  },
  {
    id: 'chicken-with-corn',
    name: 'Chicken With Corn',
    description:
      'Cooked chicken breast cubes with peppers, beef bacon, corn, and fresh mushrooms seasoned with fresh cream sauce, served with rice and vegetables.',
    price: 439.0,
    category: 'Chicken Mains',
    imageUrl: IMG.teriyaki,
  },
  {
    id: 'creamy-lemon-chicken',
    name: 'Creamy Lemon Chicken',
    description:
      'Exotic tender chicken and beef in a zesty creamy lemon sauce with buttery cheddar cheese served alongside herbed homemade roasted potatoes and rice.',
    price: 416.0,
    category: 'Chicken Mains',
    imageUrl: IMG.teriyaki,
  },
  {
    id: 'indian-butter-chicken',
    name: 'Indian Butter Chicken',
    description:
      'Special marinated Indian chicken cooked in Indian butter sauce and served with white rice.',
    price: 410.0,
    category: 'Chicken Mains',
    imageUrl: IMG.teriyaki,
  },
  {
    id: 'chicken-steak',
    name: 'Chicken Steak',
    description:
      'Chicken breast cubes with cabbage, mixed peppers, fresh onions, and zucchini, dipped in a sweet and sour sauce, topped with sesame seeds and cashews, served with paella rice.',
    price: 422.0,
    category: 'Chicken Mains',
    imageUrl: IMG.teriyaki,
  },
  {
    id: 'milano-chicken',
    name: 'Fried Chicken with Pasta',
    description:
      'Crispy fried chicken breast served with creamy Alfredo pasta, topped with melted mozzarella and Parmesan cheese, finished with fresh basil.',
    price: 445.0,
    category: 'Chicken Mains',
    imageUrl: IMG.alfredo,
    isHighlight: true,
  },
  {
    id: 'grilled-chicken-breast',
    name: 'Grilled Chicken Breast',
    description:
      'Homemade chicken breasts with a special green marinade, served with slow-cooked rice and herb-grilled vegetables.',
    price: 416.0,
    category: 'Chicken Mains',
    imageUrl: IMG.teriyaki,
  },
  {
    id: 'old-style-cordon-bleu',
    name: 'Old Style Cordon Bleu',
    description:
      'Our delicious chicken stuffed with a mixture of selected cheeses, served over golden french fries with steamed sautéed vegetables and rich mushroom sauce.',
    price: 428.0,
    category: 'Chicken Mains',
    imageUrl: IMG.teriyaki,
  },
  {
    id: 'italiano-chicken',
    name: 'Italiano Chicken',
    description:
      'Fried chicken breasts covered with creamy Alfredo sauce, smoked turkey, fried mushrooms, and provolone cheese, served with mashed potatoes and sautéed vegetables.',
    price: 445.0,
    category: 'Chicken Mains',
    imageUrl: IMG.alfredo,
  },
  {
    id: 'kamikaze-chicken',
    name: 'Kamikaze Chicken',
    description:
      'Grilled chicken topped with delicious ranch sauce and mixed cheese sauce, served with baked tortilla slices and Mexican rice.',
    price: 433.2,
    category: 'Chicken Mains',
    imageUrl: IMG.teriyaki,
  },

  // Beef & Steaks
  {
    id: 'chateaubriand',
    name: 'Steak with Mashed Potato',
    description:
      'Premium grilled steak served with creamy mashed potatoes, seasonal vegetables, and your choice of pepper or mushroom sauce.',
    price: 1425.0,
    category: 'Beef & Steaks',
    imageUrl: IMG.steak,
    isHighlight: true,
  },
  {
    id: 'truffle-schnitzel',
    name: 'Truffle Schnitzel',
    description:
      'Breaded beef schnitzel with a side of our special risotto, green pepper sauce, corn, and truffle oil.',
    price: 707.0,
    category: 'Beef & Steaks',
    imageUrl: IMG.steak,
  },
  {
    id: 'colorado-butter-steak',
    name: 'Colorado Butter Steak',
    description:
      'Tenderloin beef slices over Colorado butter sauce and butter-grilled rye bread with a special side salad and french fries.',
    price: 671.0,
    category: 'Beef & Steaks',
    imageUrl: IMG.steak,
  },
  {
    id: 'beef-tenderloin',
    name: 'Beef Tenderloin',
    description:
      'Well-cooked and marinated in a delicious brine, served with pepper risotto and roasted mushrooms.',
    price: 656.0,
    category: 'Beef & Steaks',
    imageUrl: IMG.steak,
  },
  {
    id: 'steak-and-fries',
    name: 'Steak And Fries',
    description:
      'Grilled beef tenderloin served with french fries topped with mushroom sauce and garlic butter.',
    price: 650.0,
    category: 'Beef & Steaks',
    imageUrl: IMG.steak,
  },
  {
    id: 'mushroom-beef-piccata',
    name: 'Mushroom Beef Piccata',
    description:
      'Beef slices cooked in a rich piccata sauce with fresh mushrooms, served with white rice and grilled vegetables.',
    price: 627.0,
    category: 'Beef & Steaks',
    imageUrl: IMG.steak,
  },

  // Seafood Mains
  {
    id: 'salmon',
    name: 'Salmon',
    description:
      'Seasoned with honey and mixed with orange juice and soy sauce, served with delicious risotto and roasted mushrooms.',
    price: 741.0,
    category: 'Seafood Mains',
    imageUrl: IMG.salmon,
    isHighlight: true,
  },
  {
    id: 'shrimp-and-crab-platter',
    name: 'Shrimp And Crab Platter',
    description:
      'Shrimp and crab pieces marinated in a rich creamy crab sauce, served with white rice and grilled vegetables.',
    price: 569.0,
    category: 'Seafood Mains',
    imageUrl: IMG.seafoodRisotto,
  },

  // Pasta & Risotto
  {
    id: 'seafood-risotto',
    name: 'Seafood Risotto',
    description:
      'Fresh shrimp, calamari, mussels, smoked salmon, and Parmesan cheese.',
    price: 536.0,
    category: 'Pasta & Risotto',
    imageUrl: IMG.seafoodRisotto,
    isHighlight: true,
  },
  {
    id: 'spicy-seafood',
    name: 'Spicy Seafood',
    description:
      'Seafood mix cooked in spicy Alfredo sauce with pasta and mozzarella cheese.',
    price: 490.0,
    category: 'Pasta & Risotto',
    imageUrl: IMG.seafoodRisotto,
  },
  {
    id: 'shrimp-pasta',
    name: 'Shrimp Pasta',
    description:
      'Spaghetti pasta with shrimp cooked in a white cream sauce, topped with sun-dried tomatoes, green onions, and Parmesan cheese.',
    price: 455.0,
    category: 'Pasta & Risotto',
    imageUrl: IMG.seafoodRisotto,
  },
  {
    id: 'rigatoni-beef-stroganoff',
    name: 'Beef Stroganoff',
    description:
      'Tender beef strips in rich Stroganoff sauce with fresh mushrooms, onions, and sour cream, served over rigatoni pasta and topped with grated Parmesan cheese.',
    price: 439.0,
    category: 'Pasta & Risotto',
    imageUrl: IMG.alfredo,
    isHighlight: true,
  },
  {
    id: 'chicken-stroganoff-rigatoni',
    name: 'Chicken Stroganoff Rigatoni',
    description:
      'Rigatoni pasta mixed with stroganoff sauce, chicken, fresh mushroom pieces, and grated Parmesan cheese.',
    price: 365.0,
    category: 'Pasta & Risotto',
    imageUrl: IMG.alfredo,
  },
  {
    id: 'alfredo-chiken',
    name: 'Alfredo CHIKEN',
    description:
      'Fettuccine with crispy herb-spiked Alfredo sauce and mushroom with your choice of our gourmet selections.',
    price: 341.0,
    category: 'Pasta & Risotto',
    imageUrl: IMG.alfredo,
  },
  {
    id: 'truffle-mushroom-risotto',
    name: 'Truffle Mushroom Risotto',
    description:
      'Fresh roasted mushrooms, mushroom sauce, green onions, Parmesan cheese, and truffle oil.',
    price: 341.0,
    category: 'Pasta & Risotto',
    imageUrl: IMG.seafoodRisotto,
  },

  // Appetizers & Shareables
  {
    id: 'combo-plate',
    name: 'Combo Plate',
    description:
      'A mix of chicken tender, zesty shrimp, house calamari, mozzarella slab, pulled buffalo chicken, and homemade chips served with 3 sauces.',
    price: 713.0,
    category: 'Appetizers & Shareables',
    imageUrl: IMG.appetizer,
  },
  {
    id: 'zesty-shrimp-bombers',
    name: 'Zesty Shrimp Bombers',
    description:
      'Fried buttermilk marinated shrimps topped with sriracha mayo aside with lemon wedges, sriracha dip, and salsa fresca dip.',
    price: 454.86,
    category: 'Appetizers & Shareables',
    imageUrl: IMG.appetizer,
  },
  {
    id: 'quesadellas-chicken',
    name: 'Quesadellas Chicken',
    description:
      'The Mexican tortilla bread infused with our marinated chicken, a merge of cheese and excellently lean beef bacon.',
    price: 397.86,
    category: 'Appetizers & Shareables',
    imageUrl: IMG.appetizer,
  },
  {
    id: 'classic-chili-nachos',
    name: 'Classic Chili Nachos',
    description:
      'Tortilla chips topped with delicious melted cheese and chili beef, served with lettuce, jalapeños, sour cream, salsa, and avocado crust.',
    price: 336.0,
    category: 'Appetizers & Shareables',
    imageUrl: IMG.appetizer,
  },
  {
    id: 'fried-mozzarella',
    name: 'Fried Mozzarella',
    description:
      '5 pieces of mozzarella cheese fried with panko breadcrumbs, served with special marinara sauce.',
    price: 331.0,
    category: 'Appetizers & Shareables',
    imageUrl: IMG.appetizer,
  },
  {
    id: 'old-style-texas-fries',
    name: 'Old Style Texas Fries',
    description:
      'Crispy fries topped with chili beef, melted cheese, jalapeños, sour cream, and green onions.',
    price: 329.0,
    category: 'Appetizers & Shareables',
    imageUrl: IMG.appetizer,
  },
  {
    id: 'super-tender',
    name: 'Super Tender',
    description:
      'Crispy tender chicken marinated in buttermilk and a delicious corn flour mixture, served with aioli sauce and barbecue mayonnaise sauce.',
    price: 325.0,
    category: 'Appetizers & Shareables',
    imageUrl: IMG.appetizer,
  },
  {
    id: 'pulled-buffalo-chicken',
    name: 'Pulled Buffalo Chicken',
    description:
      'Fried chicken pieces mixed with hot buffalo sauce, served with Roquefort cheese sauce.',
    price: 325.0,
    category: 'Appetizers & Shareables',
    imageUrl: IMG.appetizer,
  },
  {
    id: 'chicken-nachos',
    name: 'Chicken Nachos',
    description:
      'Tortilla chips topped with delicious chicken and melted cheese, served with lettuce, jalapeños, sour cream, salsa, and avocado crust.',
    price: 302.0,
    category: 'Appetizers & Shareables',
    imageUrl: IMG.appetizer,
  },
  {
    id: 'truffle-mushroom-fries',
    name: 'Truffle Mushroom Fries',
    description:
      'Golden crispy fries topped with rich mushroom sauce infused with truffle oil, creamy parmesan cheese, and tender crispy beef.',
    price: 222.0,
    category: 'Appetizers & Shareables',
    imageUrl: IMG.appetizer,
  },
  {
    id: 'chips-and-sauces',
    name: 'Chips And Sauces',
    description:
      'Crispy corn tortilla served with tomato salsa, zesty sour cream sauce, or our special cheese sauce.',
    price: 154.0,
    category: 'Appetizers & Shareables',
    imageUrl: IMG.appetizer,
  },
  {
    id: 'mix-cheese-pizza',
    name: 'Mix Cheese Pizza',
    description:
      'Stone-baked pizza with mozzarella, cheddar, feta, and parmesan blend, topped with oregano and fresh basil.',
    price: 425.0,
    category: 'Appetizers & Shareables',
    imageUrl: IMG.appetizer,
    isHighlight: true,
  },
  {
    id: 'chicken-hawawshi',
    name: 'Chicken Hawawshi',
    description:
      'Traditional Egyptian flatbread stuffed with spiced minced chicken, onions, peppers, and melted cheese.',
    price: 385.0,
    category: 'Appetizers & Shareables',
    imageUrl: IMG.appetizer,
    isHighlight: true,
  },

  // Soups & Salads
  {
    id: 'shrimp-avocado',
    name: 'Shrimp Avocado',
    description:
      'Seasoned shrimp pieces with avocado and mushrooms mixed with lettuce, arugula, colorful sweet peppers, carrots, cherry tomatoes, ginger slices, and green onion.',
    price: 445.0,
    category: 'Soups & Salads',
    imageUrl: IMG.salad,
  },
  {
    id: 'salmon-seed-salad-pineapple',
    name: 'Salmon Seed Salad With Pineapple',
    description:
      'Smoked salmon, lettuce, pineapple, cherry tomatoes, fresh mushrooms, apple, capers, grilled potatoes, ricotta cheese, onions, and microgreens.',
    price: 445.0,
    category: 'Soups & Salads',
    imageUrl: IMG.salad,
  },
  {
    id: 'buffalo-salad',
    name: 'Buffalo Salad',
    description:
      'Pulled fried chicken balls with hot buffalo sauce, mixed with lettuce, carrots, broccoli, cherry tomatoes, sweet corn, cucumber, raisins, and Emmental cheese.',
    price: 341.0,
    category: 'Soups & Salads',
    imageUrl: IMG.salad,
  },
  {
    id: 'california-caesar-salad',
    name: 'California Caesar Salad',
    description:
      'Lettuce, cherry tomatoes, pineapple, grilled chicken, parmesan, and toasted bread croutons with Caesar dressing.',
    price: 336.0,
    category: 'Soups & Salads',
    imageUrl: IMG.salad,
  },
  {
    id: 'mexican-chicken-salad',
    name: 'Mexican Chicken Salad',
    description:
      'Fresh mix of lettuce, cherry tomatoes, red beans, red cheddar, Mexican guacamole, and crispy tortilla strips with chicken, topped with our homemade Mexican sauce.',
    price: 325.0,
    category: 'Soups & Salads',
    imageUrl: IMG.salad,
  },
  {
    id: 'quinoa-salad',
    name: 'Quinoa Salad',
    description:
      'A healthy salad option with a mix of lettuce, chickpeas, quinoa, cucumber, cherry tomatoes, mint leaves, avocado, and lemon juice, served with a special ranch dressing.',
    price: 285.0,
    category: 'Soups & Salads',
    imageUrl: IMG.salad,
  },
  {
    id: 'creamy-chicken-soup',
    name: 'Creamy Chicken',
    description:
      'Fresh gourmet creamy chicken soup, milk and sautéed mirepoix mixed with carefully cooked chicken pieces.',
    price: 158.0,
    category: 'Soups & Salads',
    imageUrl: IMG.soup,
  },
  {
    id: 'truffle-mushroom-soup',
    name: 'Truffle Mushroom',
    description:
      'Chopped mushroom pieces with a blend of thyme, fresh cream, demi-glace, and meat extract, served with Parmesan cheese and natural truffle oil flavor.',
    price: 158.0,
    category: 'Soups & Salads',
    imageUrl: IMG.soup,
  },

  // Sandwiches
  {
    id: 'smoked-salmon-sandwich',
    name: 'Smoked Salmon',
    description:
      'Brown baguette bread stuffed with cream cheese, arugula, capers, and red onion, with slices of smoked salmon, french fries, and classic tartar sauce.',
    price: 388.0,
    category: 'Sandwiches',
    imageUrl: IMG.salmon,
  },

  // Kids & Classics
  {
    id: 'classic-burger-kids',
    name: 'Classic Burger',
    description: 'Burger patty in a soft brioche bun served with French fries.',
    price: 171.0,
    category: 'Kids & Classics',
    imageUrl: IMG.burger,
  },
  {
    id: 'chicken-alfredo-pasta-kids',
    name: 'Chicken Alfredo Pasta',
    description:
      'Penne pasta, grilled chicken, white sauce, and parmesan cheese, served with french fries.',
    price: 171.0,
    category: 'Kids & Classics',
    imageUrl: IMG.alfredo,
  },
  {
    id: 'crispy-chicken-kids',
    name: 'Crispy Chicken',
    description: '3 chicken strips served with french fries and honey mustard.',
    price: 171.0,
    category: 'Kids & Classics',
    imageUrl: IMG.appetizer,
  },

  // Desserts
  {
    id: 'lava-chocolate',
    name: 'Chocolate Lava Cake with Ice-Cream',
    description:
      'Warm chocolate lava cake with molten center, served with vanilla ice cream, chocolate drizzle, and toasted nuts.',
    price: 388.0,
    category: 'Desserts',
    imageUrl: IMG.dessert,
    isHighlight: true,
  },
  {
    id: 'lotus-cookie-dough',
    name: 'Lotus Cookie Dough',
    description:
      'Our special cookie dough with chocolate chips, topped with vanilla ice cream and chocolate sauce, served with Lotus.',
    price: 341.0,
    category: 'Desserts',
    imageUrl: IMG.dessert,
  },
  {
    id: 'molten-chocolate-tart',
    name: 'Molten Chocolate Tart',
    description:
      'Freshly baked molten cake, crumbled Ranch biscuit, and decorated chocolate mixture with vanilla ice cream.',
    price: 182.0,
    category: 'Desserts',
    imageUrl: IMG.dessert,
  },

  // Fresh Juices & Coffee
  {
    id: 'guava-juice',
    name: 'Guava',
    description: 'Sweet and tropical fruit.',
    price: 96.9,
    category: 'Fresh Juices & Coffee',
    imageUrl: IMG.beverages,
  },
  {
    id: 'ice-coffee',
    name: 'Ice Coffee',
    description:
      'مزيج شهي من الإسبريسو الغني والحليب الكريمي ورذاذ الكراميل والكاكاو العطري.',
    price: 91.2,
    category: 'Fresh Juices & Coffee',
    imageUrl: IMG.beverages,
  },
  {
    id: 'lemon-juice',
    name: 'Lemon',
    description: 'Freshly squeezed lemons rich in vitamin C.',
    price: 79.8,
    category: 'Fresh Juices & Coffee',
    imageUrl: IMG.beverages,
  },

  // Beverages
  {
    id: 'red-bull-sugar-free',
    name: 'Red Bull Sugar Free',
    description: 'مشروب طاقة خال من السكر.',
    price: 112.86,
    category: 'Beverages',
    imageUrl: IMG.beverages,
  },
  {
    id: 'red-bull-white-edition',
    name: 'Red Bull White Edition',
    description: 'الطبعة البيضاء من ريد بول، الطبعة ريد بول البيضاء.',
    price: 112.86,
    category: 'Beverages',
    imageUrl: IMG.beverages,
  },
  {
    id: 'soft-drinks',
    name: 'Soft Drinks',
    description: 'Chilled carbonated soft drink.',
    price: 86.0,
    category: 'Beverages',
    imageUrl: IMG.beverages,
  },
  {
    id: 'sparkling-water',
    name: 'Sparkling Water',
    description: 'Crisp carbonated mineral water.',
    price: 68.4,
    category: 'Beverages',
    imageUrl: IMG.beverages,
  },
  {
    id: 'small-water',
    name: 'Small Water',
    description:
      'Mineral pure and healthy water ideal for daily hydration, with no additives or preservatives.',
    price: 39.9,
    category: 'Beverages',
    imageUrl: IMG.beverages,
  },
];
