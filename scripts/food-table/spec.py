# One row per food: id | name | source ref | portions | confidence of grams | extra aliases
# Source ref: F=USDA FNDDS 2021-23, S=USDA SR Legacy, I=IFCT 2017, N=INDB, O=Open Food Facts barcode.
# Portions: unit:grams (medium), or unit:small/medium/large. The first unit is the default.
# Confidence: H = a USDA portion weight; M = derived from a source (volume, INDB serving, pack); L = app's assumption.
# Lines starting with "## " name a group.
ROWS = r"""
## Roti, paratha and bread
roti|Roti (chapati)|F2707713|piece:27/40/52 g:100|H|chapati;phulka;fulka;wheat roti;tawa roti;रोटी
paratha|Paratha (plain)|NASC097|piece:70|H|parantha;plain paratha;पराठा
aloo-paratha|Aloo paratha|NASC098|piece:100|M|aloo parantha;potato paratha
paneer-paratha|Paneer paratha|NASC105|piece:90|M|paneer parantha
methi-paratha|Methi paratha|NBFP110|piece:80|L|methi parantha
gobhi-paratha|Gobhi paratha|NASC100|piece:100|L|gobi paratha;gobhi parantha;cauliflower paratha
mooli-paratha|Mooli paratha|NASC099|piece:100|L|muli paratha;radish paratha
puri|Puri|F2707714|piece:36|H|poori;पूरी
naan|Naan|NASC142|piece:90|M|nan;butter naan;plain naan
thepla|Methi thepla|NOSR104|piece:40|M|thepla
makki-roti|Makki ki roti|NASC150|piece:85|M|makke di roti;makki roti
bread|Bread (white slice)|F2707598|slice:30|M|white bread;bread slice;double roti
toast|Toast (white bread)|F2707599|slice:27|M|bread toast
brown-bread|Brown bread (whole wheat slice)|F2707709|slice:36|H|whole wheat bread;wheat bread;atta bread
pav|Pav (soft roll)|F2707654|piece:40|L|pao;ladi pav;bun
croissant|Croissant|F2707678|piece:57|H|

## Rice and rice dishes
rice|Chawal (cooked rice)|NASC113|plate:180/250/300 katori:100 bowl:163 g:100|M|chawal;cooked rice;steamed rice;plain rice;boiled rice;bhaat;bhat;चावल
brown-rice|Brown rice (cooked)|F2708414|plate:250 katori:100 bowl:195|M|
jeera-rice|Jeera rice|NBFP134|plate:250 katori:100 bowl:163|M|jeera chawal;jeera pulao
pulao|Veg pulao|NASC115|plate:250 katori:110 bowl:206|M|pulav;vegetable pulao;veg pulav;pilaf
matar-pulao|Matar pulao|NBFP136|plate:250 katori:110|L|peas pulao
veg-biryani|Veg biryani|NASC123|plate:245 katori:110 bowl:172|H|vegetable biryani;veg biriyani;biryani veg;biryani;biriyani
chicken-biryani|Chicken biryani|F2706538|plate:245 katori:130 bowl:196|H|chicken biriyani;biryani chicken
mutton-biryani|Mutton biryani|NASC122|plate:245 katori:130 bowl:196|H|mutton biriyani;gosht biryani
fried-rice|Veg fried rice|F2708951|plate:200 katori:110 bowl:166|H|fried rice;veg fried rice
chicken-fried-rice|Chicken fried rice|F2708953|plate:200 bowl:198|H|
lemon-rice|Lemon rice|NASC124|plate:250 katori:110|M|nimbu chawal;chitranna
khichdi|Khichdi|F2709029|katori:150 bowl:207 plate:250|M|khichri;khitchdi;dal khichdi;moong dal khichdi

## Dal, legumes and curries of pulses
dal|Dal (cooked, tadka)|NOSR144|katori:150 bowl:240 cup:150|M|daal;dhal;toor dal;tur dal;arhar dal;moong dal;masoor dal;dal tadka;dal fry;yellow dal;chana dal;urad dal;दाल
dal-makhani|Dal makhani|NASC160|katori:150 bowl:287|M|dal makhni;daal makhani;makhani dal;दाल मखनी
rajma|Rajma|NASC165|katori:150 bowl:240 plate:250|M|rajma curry;rajmah;kidney bean curry
chole|Chole|NASC162|katori:150 bowl:240 plate:200|M|chhole;chana masala;chole masala;chickpea curry;safed chana
kala-chana|Kala chana curry|NASC161|katori:150 bowl:240|M|kala chana;black chana curry
lobia|Lobia curry|NASC163|katori:150 bowl:240|M|lobia;chawli
soybean-curry|Soybean curry|NASC164|katori:150 bowl:240|M|soyabean curry
sambar|Sambar|NASC167|katori:150 bowl:248|H|sambhar
rasam|Rasam|NBFP176|katori:150 bowl:250 glass:200|L|
boiled-chana|Boiled chana|F2707416|katori:110 bowl:180 g:100|H|boiled chickpeas;ubla chana
boiled-moong|Boiled moong|F2707389|katori:115 bowl:185|H|ubla moong
sprouts|Moong sprouts|F2709764|katori:40 bowl:60|M|sprouts;moong sprouts;ankurit moong

## Sabzi
mix-veg|Mix veg sabzi|F2710067|katori:150 bowl:240 plate:200|M|mix veg;mixed vegetable;sabzi;sabji;subzi;vegetable curry;mixed veg curry;सब्जी
aloo-sabzi|Aloo sabzi|NBFP239|katori:150 bowl:200|M|aloo ki sabzi;aloo curry;potato curry;aloo sabji
aloo-gobhi|Aloo gobhi|NASC171|katori:100/120/150 bowl:176|M|aloo gobi;gobhi aloo;gobhi sabzi;gobi sabzi
aloo-matar|Aloo matar|NASC190|katori:150 bowl:240|M|aloo mutter
jeera-aloo|Jeera aloo (dry)|NASC178|katori:100 plate:150|L|sookhe aloo;dry aloo sabzi
aloo-methi|Aloo methi|NASC175|katori:100 bowl:170|L|methi aloo
aloo-shimla|Aloo shimla mirch|NASC172|katori:100 bowl:170|L|shimla mirch sabzi;capsicum sabzi
bhindi|Bhindi sabzi|NBFP269|katori:100 bowl:166 plate:150|M|bhindi;bhindi sabji;bhindi fry;okra
baingan-bharta|Baingan bharta|NASC177|katori:150 bowl:240|M|baingan bhartha;baingan sabzi;brinjal sabzi
cabbage-peas|Patta gobhi matar|NASC173|katori:100 bowl:170|L|patta gobhi;cabbage sabzi;band gobhi
sarson-saag|Sarson ka saag|NASC217|katori:150 bowl:240|M|saag;sarson saag
mushroom-matar|Mushroom matar|NBFP205|katori:150 bowl:240|L|matar mushroom;mushroom sabzi
matar-paneer|Matar paneer|NASC191|katori:150 bowl:240 plate:250|M|mutter paneer
palak-paneer|Palak paneer|F2709631|katori:150 bowl:200 plate:250|M|
shahi-paneer|Shahi paneer|NASC221|katori:150 bowl:240|M|
paneer-butter-masala|Paneer butter masala|NASC222|katori:150 bowl:240|M|paneer makhani;butter paneer
kadai-paneer|Kadai paneer|NASC226|katori:150 bowl:240|M|kadhai paneer;karahi paneer
paneer-sabzi|Paneer sabzi|NASC195|katori:150 bowl:240|M|paneer curry;paneer ki sabzi
karela|Stuffed karela|NBFP604|piece:50 katori:100|L|bharwa karela;karela sabzi

## Milk, curd and dairy
milk|Milk (cow)|IL002|glass:200/250/300 cup:150 ml:100|M|cow milk;doodh;dudh;दूध
buffalo-milk|Milk (buffalo)|IL001|glass:250 cup:150 ml:100|M|bhains ka doodh
curd|Dahi (curd)|F2705418|katori:150 bowl:245 cup:150 g:100|M|dahi;curd;yogurt;yoghurt;दही
chaas|Chaas / salted lassi|NASC022|glass:200/250/300|L|chaas;chhach;buttermilk;salted lassi;namkeen lassi;mattha
paneer|Paneer|IL003|katori:150 piece:20 g:100|M|raw paneer;पनीर
khoa|Khoa (mawa)|IL004|tbsp:15 katori:100 g:100|L|mawa;khoya
cheese-slice|Cheese slice|F2705709|slice:21|H|cheese
butter|Butter|F2710154|tsp:5 tbsp:14 g:100|H|makhan;butter cube
ghee|Ghee|F2710168|tsp:5 tbsp:14 g:100|H|desi ghee;घी
oil|Cooking oil|F2710180|tsp:5 tbsp:14|H|tel;vegetable oil
cream|Cream (heavy)|F2705597|tbsp:15|H|malai
condensed-milk|Condensed milk|F2705402|tbsp:19|H|milkmaid
raita|Cucumber raita|NASC273|katori:150 bowl:240|M|raita;kheera raita
curd-chawal|Curd rice|NASC126|katori:150 bowl:216 plate:250|M|dahi chawal;dahi bhaat;thayir sadam

## Egg, chicken, mutton and fish
boiled-egg|Boiled egg|IM004|piece:50|H|egg;boiled eggs;anda;ubla anda;अंडा
egg-white|Egg white (boiled)|IM005|piece:33|M|egg whites;boiled egg white
omelette|Omelette (2 egg)|IM007|piece:100|M|omelet;anda omelette;egg omelette
egg-bhurji|Egg bhurji|NASC059|katori:100 plate:135|M|anda bhurji;scrambled egg
fried-egg|Fried egg|NASC057|piece:55|H|half fry;sunny side up
egg-curry|Egg curry|NBFP240|katori:150 bowl:240|M|anda curry
chicken-curry|Chicken curry|NASC240|katori:150 bowl:240 plate:250|H|chicken;murgh curry;chicken gravy
butter-chicken|Butter chicken|NASC242|katori:150 bowl:240|M|murgh makhani
chicken-korma|Chicken korma|NBFP222|katori:150 bowl:240|M|
chilli-chicken|Chilli chicken|NASC244|katori:150 plate:250|M|chili chicken
tandoori-chicken|Tandoori chicken|NASC241|piece:100 plate:250|L|chicken tikka;tandoori
chicken-breast|Chicken breast (roasted)|F2705964|piece:120 g:100|H|grilled chicken;chicken breast
fried-chicken|Fried chicken|F2705949|piece:85|H|
fish-curry|Fish curry|NASC246|katori:150 bowl:240 plate:250|H|machli curry;machhli curry
fish-fry|Fish fry|F2706227|piece:90 g:100|H|fried fish;machli fry
prawn-curry|Prawn curry|NBFP230|katori:150 bowl:240|M|jhinga curry;shrimp curry
fried-prawn|Fried prawns|F2706364|piece:15 plate:100|H|prawn fry
mutton-curry|Mutton curry (rogan josh)|NASC227|katori:150 bowl:240 plate:250|M|mutton;rogan josh;roghan josh;gosht
mutton-korma|Mutton korma|NBFP194|katori:150 bowl:240|M|
keema|Keema matar|NASC229|katori:150 bowl:240|M|keema;kheema;matar keema
seekh-kebab|Mutton seekh kebab|NBFP199|piece:40|L|seekh kabab;seekh kebab

## Breakfast and South Indian
idli|Idli|NASC144|piece:38 plate:152|H|idly;इडली
dosa|Dosa (plain)|F2708347|piece:35/80/155|H|plain dosa;sada dosa;डोसा
masala-dosa|Masala dosa|NASC146|piece:113/267/350|M|
vada|Medu vada|F2709130|piece:30 plate:90|H|medu vada;urad vada;wada
upma|Upma|NBFP039|bowl:170 katori:110 plate:200|H|rava upma;suji upma;उपमा
semiya-upma|Semiya upma|NBFP040|bowl:170 katori:110 plate:200|L|vermicelli upma;sevai upma
poha|Poha|NBFP045|plate:180 katori:100 bowl:150|L|pohe;veg poha;kanda poha;पोहा
besan-chilla|Besan chilla|NOSR100|piece:52|M|chilla;cheela;besan cheela
moong-chilla|Moong dal chilla|NBFP046|piece:100|L|moong chilla;pesarattu
dhokla|Dhokla|NASC474|piece:40 plate:160|M|
sabudana-khichdi|Sabudana khichdi|NOSR099|katori:150 bowl:200 plate:200|L|sago khichdi
oats|Oats porridge (with milk)|F2708383|bowl:240 katori:150 cup:240|H|oats;oatmeal;porridge;milk oats
cornflakes-milk|Cornflakes with milk|NASC051|bowl:250|L|cornflakes and milk
cornflakes|Cornflakes (dry)|F2708453|bowl:30 cup:30 g:100|H|corn flakes
daliya|Meetha daliya|NASC047|bowl:250 katori:150|L|daliya;dalia
veg-sandwich|Veg sandwich|NBFP455|piece:120|L|sandwich;vegetable sandwich;tomato cucumber sandwich
grilled-sandwich|Grilled cheese sandwich|F2705801|piece:116|H|cheese sandwich;cheese toast
egg-sandwich|Egg sandwich|NASC024|piece:180|H|anda sandwich
chicken-sandwich|Chicken sandwich|NASC028|piece:150|L|
coconut-chutney|Coconut chutney|NASC386|tbsp:16 katori:75|M|nariyal chutney;chutney
green-chutney|Green chutney|NOSR098|tbsp:15 katori:75|M|hari chutney;pudina chutney;dhaniya chutney

## Snacks and fast food
samosa|Samosa|F2708730|piece:100 plate:200|H|aloo samosa;समोसा
papad|Papad (roasted)|F2707429|piece:9|H|papadum
french-fries|French fries|F2709461|plate:100 packet:70|M|fries
potato-chips|Potato chips|F2709421|packet:28 g:100|M|chips;wafers
popcorn|Popcorn|F2708221|bowl:30 cup:11|M|
pizza|Cheese pizza|F2708614|slice:110 piece:110|H|pizza slice;pizza
veg-burger|Veg burger|F2707481|piece:160|H|burger;veggie burger
cheese-burger|Cheeseburger|F2706888|piece:165|H|
chicken-burger|Chicken burger|F2707018|piece:145|H|
momos|Momos (steamed)|F2708708|piece:25 plate:150|M|momo;dumplings
spring-roll|Veg spring roll|F2708700|piece:64 plate:128|H|
chowmein|Veg chowmein|NASC134|plate:250 bowl:220|M|chow mein;noodles;veg noodles;hakka noodles
chicken-chowmein|Chicken chowmein|NASC135|plate:250 bowl:220|M|chicken noodles
pav-bhaji|Pav bhaji|NOSR112|plate:581 katori:150|M|pao bhaji;पाव भाजी
pasta|Pasta (tomato sauce)|F2708831|plate:250 bowl:250|L|red sauce pasta;macaroni
nachos|Nachos with cheese|F2708577|plate:135|H|
peanuts|Roasted peanuts|F2707515|katori:90 tbsp:9 g:100|M|peanut;moongfali;mungfali
almonds|Almonds|IH001|piece:1.2 katori:90 g:100|H|badam;almond
cashews|Cashews|IH005|piece:1.5 katori:80 g:100|H|kaju;cashew
pistachios|Pistachios|IH018|piece:0.7 katori:80 g:100|L|pista
walnuts|Walnuts|IH021|piece:4 katori:60 g:100|L|akhrot;walnut
raisins|Raisins|IE057|tbsp:10 katori:90|M|kishmish
dates|Dates|IE017|piece:8|H|khajoor;khajur;date
coconut|Fresh coconut|IH007|piece:25 katori:50|L|nariyal

## Sweets, bakery and condiments
ladoo|Ladoo|F2710351|piece:60|H|laddu;laddoo;motichoor ladoo
besan-ladoo|Besan ladoo|NASC343|piece:35|M|besan laddu
barfi|Barfi|NASC335|piece:45|H|burfi
kaju-katli|Kaju katli|NASC339|piece:20|L|kaju barfi
suji-halwa|Suji halwa|NASC293|katori:100 bowl:160|M|halwa;sooji halwa;sheera
gajar-halwa|Gajar halwa|NASC295|katori:100 bowl:168|M|carrot halwa
kheer|Rice kheer|F2705685|katori:150 bowl:260|H|kheer;chawal ki kheer
ice-cream|Ice cream|F2705630|piece:66 katori:100 cup:135|M|icecream;vanilla ice cream;ice cream scoop
cake|Cake|F2707853|piece:30/65/100|M|cake slice
chocolate-cake|Chocolate cake|F2707868|piece:65|H|
pastry|Pastry (black forest)|NASC431|piece:80|L|pastry;black forest pastry
cookie|Chocolate chip cookie|F2707909|piece:30|H|cookies;choco chip cookie
doughnut|Doughnut|F2708062|piece:60|M|donut
chocolate|Milk chocolate|F2710328|piece:10 packet:45 g:100|M|
sugar|Sugar|F2710258|tsp:4.2 tbsp:12.5|H|chini;cheeni;shakkar
jaggery|Jaggery (gur)|II001|piece:10 tsp:4 tbsp:12|L|gur;gud
honey|Honey|F2710281|tsp:7 tbsp:21|M|shahad
jam|Jam|O?kissan mixed fruit jam|tsp:7 tbsp:20|M|mixed fruit jam
peanut-butter|Peanut butter|F2707537|tbsp:16|H|
mayonnaise|Mayonnaise|F2710204|tbsp:14|H|mayo
ketchup|Tomato ketchup|F2709733|tbsp:17|H|sauce;tomato sauce
pickle|Mango pickle|NASC507|tbsp:15 tsp:5|M|achar;achaar;aam ka achaar;pickle

## Drinks
chai|Chai (milk and sugar)|F2710506|cup:100/150/200 glass:200 ml:100|M|tea;chai with sugar;milk tea;masala chai;adrak chai;doodh wali chai;चाय
black-tea|Black tea (no sugar)|F2710488|cup:150|M|black chai;lemon tea without sugar
green-tea|Green tea|F2710490|cup:150|M|
black-coffee|Black coffee (no sugar)|F2710375|cup:150|M|
coffee|Coffee with milk (no sugar)|F2710386|cup:150 glass:240|M|milk coffee;latte;cappuccino;coffee
cold-coffee|Cold coffee|NBFP013|glass:200/250/300|M|
hot-chocolate|Hot chocolate|NBFP011|cup:150 glass:248|M|cocoa;drinking chocolate
nimbu-pani|Nimbu pani (sweet)|NASC008|glass:200/250/300|L|lemonade;nimbu paani;shikanji;lemon water with sugar
coconut-water|Coconut water|IK002|glass:200/250/300 ml:100|M|nariyal pani;nariyal paani
sugarcane-juice|Sugarcane juice|II002|glass:200/250/300 ml:100|M|ganne ka ras;ganna juice
orange-juice|Orange juice|F2709186|glass:200/250/300 ml:100|M|santre ka juice
apple-juice|Apple juice|F2709320|glass:200/250/300 ml:100|M|
mango-shake|Mango shake|NASC017|glass:250/300/350|M|mango milkshake;aam shake
banana-shake|Banana shake|NASC016|glass:250/300/350|M|banana milkshake;kela shake
thandai|Thandai|NOSR005|glass:200/250/300|M|
aam-panna|Aam panna|NASC005|glass:200/250/300|M|
jaljeera|Jal jeera|NBFP024|glass:200/250/300|L|jal jeera
cola|Cola soft drink|F2710541|glass:250 ml:100|M|coke;coca cola;pepsi;thums up;cold drink;soft drink
lemon-soda|Lemon soft drink|F2710551|glass:250 ml:100|M|sprite;limca;7up;fanta;mirinda
energy-drink|Energy drink|F2710756|glass:250 ml:100|M|red bull
beer|Beer|F2710616|glass:330 ml:100|M|
soy-milk|Soy milk (sweetened)|F2705404|glass:250 cup:150|M|soya milk
veg-soup|Vegetable soup|F2710113|bowl:245 cup:150|H|soup;veg soup
tomato-soup|Tomato soup|F2709757|bowl:245 cup:150|H|tamatar soup
hot-sour-soup|Hot and sour soup|NASC092|bowl:245|H|
sweet-corn-soup|Sweet corn soup|NOSR133|bowl:245|M|corn soup
chicken-soup|Chicken noodle soup|F2709149|bowl:245|H|chicken soup

## Fruit
banana|Banana|IE012|piece:80/100/126 g:100|M|kela;केला
apple|Apple|IE001|piece:120/165/200 g:100|M|seb;सेब
mango|Mango|IE039|piece:150/210/260 katori:100 bowl:165|H|aam;आम
orange|Orange|IE047|piece:100/130/154|M|santra
mosambi|Mosambi (sweet lime)|IE034|piece:150|L|mosambi;sweet lime;musambi
papaya|Papaya|IE049|bowl:165 katori:110 piece:40|H|papita
guava|Guava|IE028|piece:60/100/150|L|amrood;amrud;peru
grapes|Grapes|IE026|bowl:150 katori:100|H|angoor
watermelon|Watermelon|IE065|bowl:150 piece:280 katori:100|M|tarbooz;tarbuj
muskmelon|Muskmelon|IE046|bowl:160 katori:100|M|kharbooja;kharbuja
pomegranate|Pomegranate|IE055|bowl:175 katori:100 piece:200|M|anar;anaar
pineapple|Pineapple|IE053|slice:56 bowl:165 piece:56|H|ananas
chikoo|Chikoo (sapota)|IE060|piece:80|L|chiku;chickoo;sapota
litchi|Litchi|IE035|piece:10|H|lychee
pear|Pear|IE051|piece:180|H|nashpati
custard-apple|Custard apple|IE016|piece:120|L|sitaphal;sharifa
jamun|Jamun|IE031|piece:8 katori:100|L|
strawberry|Strawberry|IE063|piece:18 bowl:150|H|strawberries
peach|Peach|IE050|piece:150|H|aadu
plum|Plum|IE054|piece:75|H|aloo bukhara
fig|Fig (fresh)|IE020|piece:50|H|anjeer

## Salad vegetables and boiled sides
cucumber|Cucumber|ID043|piece:200 katori:80 plate:120|M|kheera;khira;kakdi
tomato|Tomato|ID076|piece:100 katori:100|M|tamatar
onion|Onion|IG017|piece:100 katori:80|M|pyaz;pyaaz
carrot|Carrot|IF002|piece:60 katori:80|H|gajar
radish|Radish|IF010|piece:100 katori:80|L|mooli
beetroot|Beetroot|IF001|piece:80 katori:80|H|chukandar
boiled-potato|Boiled potato|F2709388|piece:60/100/170|M|boiled aloo;ubla aloo;aloo
sweet-potato|Sweet potato (boiled)|F2709702|piece:80/150/235|H|shakarkandi;shakarkand
boiled-corn|Boiled corn (bhutta)|F2709910|piece:55/105/150 katori:110|H|bhutta;corn;makka

## Packaged (Open Food Facts)
parle-g|Parle-G biscuit|O?parle-g|piece:5.5 packet:55 g:100|L|biscuit;biscuits;glucose biscuit;parle g
marie|Marie biscuit (Britannia)|O?britannia marie gold|piece:5 g:100|L|marie gold;marie biscuit
good-day|Good Day biscuit|O?britannia good day|piece:9 g:100|L|good day
bourbon|Bourbon biscuit|O?britannia bourbon|piece:12 g:100|L|bourbon
monaco|Monaco biscuit|O?parle monaco|piece:4 g:100|L|monaco
hide-seek|Hide & Seek biscuit|O?parle hide and seek|piece:8 g:100|L|hide and seek
krackjack|Krackjack biscuit|O?parle krackjack|piece:6 g:100|L|krack jack
fifty-fifty|50-50 biscuit|O?britannia 50-50|piece:5 g:100|L|50 50;fifty fifty
digestive|Digestive biscuit (NutriChoice)|O?britannia nutrichoice digestive|piece:11 g:100|L|digestive
oreo|Oreo biscuit|O?oreo india|piece:11 g:100|L|oreo
maggi|Maggi masala noodles (dry weight)|O?maggi masala noodles|packet:70 g:100|M|maggi;instant noodles
yippee|Yippee noodles (dry weight)|O?yippee noodles|packet:65 g:100|M|yippee
lays|Lays Magic Masala|O?lays india magic masala|packet:28 g:100|M|lays
kurkure|Kurkure Masala Munch|O?kurkure masala munch|packet:28 g:100|M|kurkure
bhujia|Aloo bhujia (Haldiram's)|O?haldiram aloo bhujia|tbsp:8 katori:60 g:100|M|bhujia;namkeen;sev
moong-namkeen|Moong dal namkeen|O?haldiram moong dal namkeen|tbsp:12 katori:80 g:100|M|moong dal namkeen
soan-papdi|Soan papdi|O?haldiram soan papdi|piece:25 g:100|L|sohan papdi
amul-butter|Amul butter|O?amul butter|tsp:5 tbsp:14 g:100|M|
amul-cheese|Amul cheese slice|O?amul cheese slices|slice:20 g:100|M|amul cheese
toned-milk|Toned milk (Amul Taaza)|O?amul taaza toned milk|glass:250 cup:150 ml:100|M|toned milk;amul taaza
gold-milk|Full cream milk (Amul Gold)|O?amul gold milk|glass:250 cup:150 ml:100|M|full cream milk;amul gold
amul-dahi|Amul Masti dahi|O?amul masti dahi|katori:150 g:100|M|packet dahi
amul-lassi|Amul lassi|O?amul lassi|glass:200/250/300 packet:200 ml:100|M|sweet lassi;lassi;meethi lassi
dairy-milk|Cadbury Dairy Milk|O?cadbury dairy milk|piece:5 packet:25 g:100|M|dairy milk
kitkat|KitKat|O?kitkat india|piece:10 packet:37 g:100|M|kit kat
five-star|Cadbury 5 Star|O?cadbury 5 star|packet:20 piece:20 g:100|M|5 star;five star
munch|Nestle Munch|O?nestle munch|packet:10 piece:10 g:100|M|munch
frooti|Frooti|O?frooti|packet:160 glass:200 ml:100|M|mango drink
maaza|Maaza|O?maaza|glass:250 packet:250 ml:100|M|
real-juice|Real mixed fruit juice|O?real mixed fruit juice|glass:200 ml:100|M|packaged juice;mixed fruit juice
bournvita|Bournvita powder|O?bournvita|tbsp:10 tsp:5|M|
horlicks|Horlicks powder|O?horlicks|tbsp:10 tsp:5|M|
milk-rusk|Milk rusk (Britannia)|O?britannia milk rusk|piece:10 g:100|L|rusk;toast rusk
saffola-oats|Saffola masala oats (dry weight)|O?saffola oats|packet:40 g:100|M|masala oats
quaker-oats|Quaker oats (dry weight)|O?quaker oats india|tbsp:8 katori:60 g:100|M|dry oats
dark-fantasy|Sunfeast Dark Fantasy|O?sunfeast dark fantasy|piece:12 g:100|L|dark fantasy
mad-angles|Bingo Mad Angles|O?bingo mad angles|packet:33 g:100|M|mad angles
"""
