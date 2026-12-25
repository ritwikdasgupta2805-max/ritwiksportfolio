// A ceramic piece for each day, from the V&A in London and The Met in New York,
// leaning towards the quirky and flamboyant. V&A photographs are served by the V&A's own
// image service, as its collections API allows for display; Met pieces are all Open Access
// (public domain) and served from the Met's image server. Each piece links back to its page
// at the museum.
// V&A rows: [V&A object number, image id, artist, piece, year]

const P = [
  ['O19254', '2006AN7550', 'Hans Coper', 'White pot on high foot', '1975'],
  ['O19247', '2011EW8772', 'Hans Coper', 'Large flat bottle', '1958'],
  ['O19255', '2009CB6044', 'Hans Coper', 'Bud-shaped pot', '1968'],
  ['O19249', '2008BR5237', 'Hans Coper', 'Large oval-bodied pot', '1968'],
  ['O19250', '2006AN7559', 'Hans Coper', 'Bottle form with ridged shoulders', '1968'],
  ['O19256', '2006AN7491', 'Hans Coper', 'Black form on square foot', '1975'],
  ['O19252', '2009CB8451', 'Hans Coper', 'Flat spade-shaped pot', '1968'],
  ['O19248', '2021MV9980', 'Hans Coper', 'Bowl', '1958'],
  ['O1278331', '2015HL8250', 'Lucie Rie', 'Vase', 'c. 1980'],
  ['O1278330', '2015HL8251', 'Lucie Rie', 'Vase', 'c. 1983'],
  ['O1278329', '2015HL8252', 'Lucie Rie', 'Vase', 'c. 1975'],
  ['O1278328', '2015HP0005', 'Lucie Rie', 'Bowl', 'c. 1958'],
  ['O1278326', '2015HN4139', 'Lucie Rie', 'Bowl', 'c. 1964'],
  ['O19649', '2008BT4545', 'Lucie Rie', 'Bottle', '1967'],
  ['O19645', '2006AN7734', 'Lucie Rie', 'Bottle', '1959'],
  ['O19653', '2006AN7581', 'Lucie Rie', 'Dish', '1967'],
  ['O1192588', '2009CP8821', 'Edmund de Waal', 'Signs & Wonders', '2009'],
  ['O155532', '2010EL6156', 'Edmund de Waal', 'Pot', '2001–2002'],
  ['O101078', '2006AE5834', 'Edmund de Waal', 'Lidded jar', '2001'],
  ['O145681', '2006BA1230', 'Edmund de Waal', 'Bowl', 'c. 1995'],
  ['O154725', '2006BA1146', 'Edmund de Waal', 'Teapot', '1996'],
  ['O19568', '2026PT0742', 'Magdalene Odundo', 'Symmetrical ribbed pot', '1983'],
  ['O1325823', '2017KL2666', 'Magdalene Odundo', 'Pot', '1982'],
  ['O1486317', '2019MB1746', 'Akiko Hirai', 'Eclipse Night, moon jar', '2019'],
  ['O1459729', '2018LF6940', 'Claire Curneen', 'Tending the Fires', '2016'],
  ['O19327', '2009CT1330', 'Elizabeth Fritsch', 'Funeral Urn: Windblown', '1984'],
  ['O19324', '2006AN7501', 'Elizabeth Fritsch', 'Vase', '1975'],
  ['O1370001', '2019MK5445', 'Alison Britton', 'Ruse', '2012'],
  ['O1257304', '2015HY0260', 'Alison Britton', 'Outpour', '2012'],
  ['O1370002', '2022ND1328', 'Alison Britton', 'Outcrop', '2015'],
  ['O1300082', '2015HL8249', 'Alison Britton', 'Green and Brown Pot', '1996–1998'],
  ['O1300080', '2015HN9997', 'Alison Britton', 'Yellow Pot', '1990'],
  ['O1300079', '2015HN9993', 'Alison Britton', 'Blue and White Tilted Pot', '1990'],
  ['O1300076', '2015HN9992', 'Alison Britton', 'High Spouted Pot', '1988'],
  ['O1300075', '2015HN9987', 'Alison Britton', 'Double Pot, Brown and White', '1987'],
  ['O297146', '2009CD6947', 'Gordon Baldwin', 'Vessel in the Form of an Ancient Sound I', '2007'],
  ['O19124', '2006AN7144', 'Gordon Baldwin', 'Avis II', '1984'],
  ['O19123', '2006AN8408', 'Gordon Baldwin', 'Extended dish: Seferis Series No. 1', '1980'],
  ['O19122', '2006AJ5183', 'Gordon Baldwin', 'Fragments of painting in the form of a dish', '1976'],
  ['O19119', '2006BD0871', 'Gordon Baldwin', 'Reptilian Black', '1969–1970'],
  ['O130781', '2009CD6997', 'Gordon Baldwin', 'Vessel from a Quartet II', '2004–2005'],
  ['O130780', '2010EH9785', 'Gordon Baldwin', 'Venus Love Trap Vessel II', '2003–2004'],
  ['O155417', '2006BB6345', 'Gordon Baldwin', 'Dark Rocking Piece', '1992'],
  ['O1370208', '2019MB2859', 'Gordon Baldwin', 'Torso pot', '1964'],
  ['O1717216', '2023NM7099', 'Jennifer Lee', 'Mashiko 73-19', '2019'],
  ['O1717215', '2023NM7098', 'Jennifer Lee', 'Mashiko 30-19', '2019'],
  ['O1717214', '2023NM7097', 'Jennifer Lee', 'Mashiko 15-19', '2019'],
  ['O297178', '2010EL4696', 'Jennifer Lee', 'Pale, haloed granite traces, bronze specks', '2007'],
  ['O19507', '2009CB8491', 'Jennifer Lee', 'Vase', '1985'],
  ['O19610', '2024NU0071', 'Jacqueline Poncelet', 'Form', '1981'],
  ['O19607', '2006AN7486', 'Jacqueline Poncelet', 'Vase', '1976'],
  ['O19606', '2006AN7497', 'Jacqueline Poncelet', 'Bowl', '1976'],
  ['O118576', '2020MM2508', 'Jacqueline Poncelet', 'Dish', '1985'],
  ['O145689', '2006AW0754', 'Richard Slee', 'Landscape with Hippo', '1997'],
  ['O122629', '2007BM7322', 'Richard Slee', 'Siphoned Modernism', '2001'],
  ['O19680', '2019LN3461', 'Richard Slee', 'Cornucopia', '1983'],
  ['O19678', '2006AN8309', 'Richard Slee', 'Jar and cover', '1981'],
  ['O19682', '2006AN7476', 'Richard Slee', 'Dish', '1988'],
  ['O1285015', '2018KN7205', 'Julian Stair', 'Teapot', '1996'],
  ['O1285013', '2018KN7210', 'Julian Stair', 'Coffee pot', '1996'],
  ['O1285012', '2018KP2035', 'Julian Stair', 'Jug', '1996'],
  ['O153385', '2024NY4237', 'Ruth Duckworth', 'Two Forms', '1985'],
  ['O153562', '2006AY9611', 'Ruth Duckworth', 'Form', '1980'],
  ['O19295', '2006AN7599', 'Ruth Duckworth', 'Form', '1966'],
  ['O19293', '2006AN7649', 'Ruth Duckworth', 'Vase', '1959'],
  ['O19294', '2006AN7625', 'Ruth Duckworth', 'Tile Mask', '1962'],
  ['O24536', '2009CB6048', 'Shōji Hamada', 'Vase', '1967'],
  ['O24083', '2006BD6434', 'Shōji Hamada', 'Dish', '1972'],
  ['O24449', '2009CB8540', 'Shōji Hamada', 'Tea bowl', 'c. 1935–1950'],
  ['O297210', '2009CD2679', 'Ladi Kwali', 'Oil jar and stopper', '1960s'],
  ['O69709', '2008BT2607', 'Ladi Kwali', 'Pot', 'c. 1957'],
  ['O297211', '2009CC4855', 'Ladi Kwali', 'Dish', 'c. 1966'],
  ['O297209', '2009CD2680', 'Ladi Kwali', 'Beer mug', 'c. 1967'],
  ['O35166', '2006BA0723', 'Gwyn Hanssen Pigott', 'Cups', 'c. 1959'],
  ['O1176909', '2009CE2198', 'Felicity Aylieff', 'Chasing Black', '2006'],
  ['O1173325', '2009CR0611', 'Ken Eastman', 'Imari Vase No. 2', '2009'],
  ['O1173333', '2010EH9814', 'Ken Eastman', 'Gold Aves Vase No. 8', '2009'],
  ['O1173329', '2010EH9820', 'Ken Eastman', 'Autumn Accent Vase No. 5', '2009'],
  ['O19864', '2006AN8232', 'Ewen Henderson', 'Vase', '1984'],
  ['O19863', '2006AN8272', 'Ewen Henderson', 'Vase', '1982'],
  ['O19382', '2006AN8130', 'Ewen Henderson', 'Teabowl', '1987'],
  ['O19862', '2006AN8446', 'Ewen Henderson', 'Vase', '1979'],
  ['O19839', '2006AN8147', 'Takeshi Yasuda', 'Dish', '1984'],
  ['O85527', '2006BA1204', 'Takeshi Yasuda', 'Goblet', '1998'],
  ['O154705', '2006BA1147', 'Takeshi Yasuda', 'Cream jug', '1996'],
  ['O297153', '2009CD6955', 'Martin Smith', 'Cord & Discord No. 9', '2007'],
  ['O155525', '2006BA1315', 'Martin Smith', 'Fact & Expectation No. 1', '1992'],
  ['O97435', '2006BB6351', 'Martin Smith', 'Presence & Absence No. 2', '1998'],
  ['O130775', '2007BL4468', 'Martin Smith', 'Cord & Discord No. 1', '2006'],
];

// Famous potters at their most playful and flamboyant: shown three days out of four.
const Q = [
  ['O77964', '2006AN1769', 'Robert Wallace Martin', 'Wally Bird jar', '1891'],
  ['O148466', '2007BP0946', 'Robert Wallace Martin', 'Tobacco jar', '1887'],
  ['O33745', '2009CC7069', 'Martin Brothers', 'Figure', '1903'],
  ['O151600', '2008BT2561', 'Robert Wallace Martin', 'Chess piece', '1902'],
  ['O150389', '2008BT0612', 'Robert Wallace Martin', 'Chess piece', '1902'],
  ['O229059', '2009CB0838', 'Grayson Perry', 'My Heroes', '1994'],
  ['O132609', '2006AG5189', 'Bernard Palissy', 'Rustic dish', '1600–50'],
  ['O119161', '2006BE8338', 'Bernard Palissy', 'Rustic dish', '1570–90'],
  ['O332754', '2006AT7767', 'Bernard Palissy', 'Dish with creatures', 'c. 1555–65'],
  ['O77705', '2006AM9933', 'Bernard Palissy', 'Ewer', '1580–1600'],
  ['O151773', '2009CA1754', 'Clarice Cliff', 'Delicia jar', '1929–30'],
  ['O150045', '2006AL0647', 'Clarice Cliff', 'Lotus jug', 'c. 1929–31'],
  ['O150039', '2006AL0583', 'Clarice Cliff', 'Sunray vase', 'c. 1929'],
  ['O150051', '2009CD6964', 'Clarice Cliff', 'Bizarre plate', '1928'],
  ['O150040', '2009CD6944', 'Clarice Cliff', 'Inspiration Caprice plate', '1929–31'],
  ['O150036', '2009CD6804', 'Clarice Cliff', 'Conical sugar caster', 'c. 1936'],
  ['O151776', '2009CA0251', 'Clarice Cliff', 'Biarritz plate', 'c. 1930'],
  ['O77926', '2024NX3557', 'William De Morgan', 'Lustre vase and cover', '1888–98'],
  ['O8052', '2006AP5593', 'William De Morgan', 'Lustre dish', '1880–85'],
  ['O77990', '2006AN5608', 'William De Morgan', 'Punch bowl', 'c. 1900'],
  ['O150348', '2006AE9455', 'William De Morgan', 'Vase', 'c. 1895'],
  ['O150349', '2008BT2739', 'William De Morgan', 'Bottle', 'c. 1895'],
  ['O153572', '2010EC2357', 'William De Morgan', 'Dish', 'c. 1885'],
  ['O83515', '2006BC5321', 'Philip Eglin', 'Microwave Oven Safe Madonna', '2001'],
  ['O145554', '2008BT4230', 'Philip Eglin', 'Venus et Amour', '1990'],
  ['O12493', '2006BB1609', 'Philip Eglin', 'Bucket', '1995'],
  ['O122328', '2006AX7024', 'Pablo Picasso', 'Cavalier sur sa Monture', 'c. 1951'],
  ['O126320', '2007BM7317', 'Pablo Picasso', 'An Artist at his Easel', '1954'],
  ['O126324', '2020MT0878', 'Pablo Picasso', 'Dish', 'c. 1957'],
  ['O1227018', '2011EY1968', 'Ettore Sottsass', 'Totem', 'c. 1965'],
  ['O1175423', '2010EM3894', 'Ettore Sottsass', 'Mumansk', '1982'],
  ['O9172', '2007BP4794', 'Ettore Sottsass', 'Euphrates', '1983'],
  ['O22877', '2007BP4450', 'Daisy Makeig-Jones', 'Ghostly Wood jar', 'c. 1916–32'],
  ['O22869', '2007BP4448', 'Daisy Makeig-Jones', 'Fairyland lustre vase', 'c. 1916–41'],
  ['O1725551', '2022NC5532', 'Daisy Makeig-Jones', 'Fairyland lustre bowl', 'c. 1923'],
  ['O297664', '2010EL5016', 'Kate Malone', 'Monster Lily Leaf', 'c. 1986–87'],
  ['O341754', '2006BF8533', 'Taxile Doat', 'Les Trois Déesses', '1900'],
  ['O153556', '2006BF9486', 'Betty Woodman', 'Pillow Vase', '1982'],
  ['O1241465', '2015HM9497', 'Betty Woodman', 'Arezzo', '1984'],
  ['O1430834', '2018KT8903', 'Grayson Perry', 'Matching Pair', '2017'],
  ['O1171502', '2009CP2897', 'Kate Malone', 'Snow Lady Gourd', '2008'],
  ['O56573', '2006BB9711', 'Kate Malone', 'Millennium Jug of Symbols', '1999'],
  ['O19326', '2006BE7695', 'Elizabeth Fritsch', 'Optical pot', '1980'],
  ['O19325', '2006AN8416', 'Elizabeth Fritsch', 'Saxophone and Piano Duo', '1978'],
  ['O1260576', '2013GJ7042', 'Carol McNicoll', 'Home Sweet Home', '2011'],
  ['O19550', '2006AC9533', 'Carol McNicoll', 'Bowl', '1985'],
  ['O19551', '2006AN7479', 'Carol McNicoll', 'Teapot', '1988'],
  ['O79796', '2006AY9402', 'Carol McNicoll', 'Planter', '1998'],
  ['O1458765', '2018LG3866', 'Peter Voulkos', 'Sculpture', '1957–58'],
  ['O1458764', '2018LG3869', 'Peter Voulkos', 'Pinatubo', '1994'],
  ['O153396', '2006BE6035', 'Peter Voulkos', 'Plate', '1977'],
  ['O141720', '2007BR3970', 'Lucio Fontana', 'Figure group', 'c. 1951'],
  ['O1194507', '2011EY8333', 'Adrian Saxe', 'Untitled vessel', '1985'],
  ['O153392', '2006BE6132', 'Beatrice Wood', 'Blue Crater Lustre Footed Bowl', '1978'],
];

// The Met, Open Access (checked public domain with an image, Dec 2026).
// Rows: [Met object ID, image path under CRDImages/, artist, piece, year]
const MET_Q = [
  ['19874', 'ad/web-large/L.2009.22.257.jpg', 'George E. Ohr', 'Vase', '1897–1900'],
  ['20358', 'ad/web-large/L.2009.22.306.jpg', 'George E. Ohr', 'Vase', 'c. 1897–1900'],
  ['19876', 'ad/web-large/L.2009.22.259.jpg', 'George E. Ohr', 'Vase', 'c. 1895–96'],
  ['19873', 'ad/web-large/L.2009.22.256.jpg', 'George E. Ohr', 'Vase', 'c. 1897–1900'],
  ['20357', 'ad/web-large/L.2009.22.305.jpg', 'George E. Ohr', 'Vase', 'c. 1897–1900'],
  ['19875', 'ad/web-large/L.2009.22.258.jpg', 'George E. Ohr', 'Vase', '1900'],
  ['19879', 'ad/web-large/L.2009.22.262.jpg', 'George E. Ohr', 'Vase', 'c. 1897–1900'],
  ['20154', 'ad/web-large/L.2009.22.278.jpg', 'George E. Ohr', 'Vase', 'c. 1897–1900'],
  ['19878', 'ad/web-large/L.2009.22.261.jpg', 'George E. Ohr', 'Vase', 'c. 1897–1900'],
  ['20145', 'ad/web-large/L.2009.22.280.jpg', 'George E. Ohr', 'Vase', 'c. 1897–1900'],
  ['19877', 'ad/web-large/L.2009.22.260.jpg', 'George E. Ohr', 'Vase', 'c. 1897–1900'],
  ['716909', 'ad/web-large/DP-14161-160.jpg', 'George E. Ohr', 'Vase', 'c. 1897–1900'],
  ['670806', 'es/web-large/DP-1687-027.jpg', 'Christopher Dresser', 'Bottle vase', 'c. 1882'],
  ['823195', 'es/web-large/DP-17634-019.jpg', 'Christopher Dresser', 'Vase with handles', 'c. 1882'],
  ['658718', 'es/web-large/DP704404.jpg', 'Christopher Dresser', 'Tall vase', 'c. 1892–94'],
  ['239487', 'es/web-large/DP330150.jpg', 'Christopher Dresser', 'Vase with goat masks', 'c. 1894'],
  ['210899', 'es/web-large/DT5016.jpg', 'Christopher Dresser', 'Wave bowl', 'c. 1880'],
  ['207713', 'es/web-large/DT5885.jpg', 'Christopher Dresser for Minton', 'U-shaped vase', '1886 or 1889'],
];
const MET_C = [
  ['63148', 'as/web-large/DP258078.jpg', 'Style of Hon’ami Kōetsu', 'Red Raku tea bowl', '18th century'],
  ['63180', 'as/web-large/DP260410.jpg', 'Style of Hon’ami Kōetsu', 'Red Raku tea bowl', '18th century'],
  ['902199', 'as/web-large/DP-32442-001.jpg', 'Raku Ichinyū', 'Black Raku tea bowl, “Setting Sun”', 'late 17th century'],
  ['827671', 'as/web-large/DP-41041-001.jpg', 'Style of Raku Chōjirō', 'Black Raku tea bowl, “Twilight by the Maples”', '17th century'],
  ['62607', 'as/web-large/DP-14610-080.jpg', 'Seto ware, Japan', 'Tea bowl with crescent moon and plum blossoms', '17th century'],
  ['45432', 'as/web-large/DP231900.jpg', 'Joseon dynasty, Korea', 'Moon jar', 'second half 18th century'],
  ['851661', 'as/web-large/DP-21651-001.jpg', 'Joseon dynasty, Korea', 'Jar with lid', '15th–16th century'],
  ['42465', 'as/web-large/DP342538.jpg', 'Jun ware, China', 'Bowl', 'first half 12th century'],
  ['50233', 'as/web-large/DP-46058-001.jpg', 'Jun ware, China', 'Bowl with copper-red splash', '12th–13th century'],
  ['48117', 'as/web-large/DP-18153-001.jpg', 'Jian ware, China', 'Hare’s-fur tea bowl', '11th–12th century'],
];

// Cooper Hewitt, Smithsonian Design Museum (checked: each has a photo, Dec 2026). Shown for personal,
// non-commercial use under the Smithsonian's terms. Rows: [object ID, Smithsonian image ID, artist, piece, year]
const CH_Q = [
  ['18631867', 'CHSDM-335D530A247A2-000001', 'Ettore Sottsass', 'Cherries teapot', '1987'],
  ['404734449', 'CHSDM-285996_01-000001', 'Matteo Thun for Memphis', 'Nefertiti teapot', 'c. 1981'],
  ['18802757', 'CHSDM-1984-70-1abEllenMcDermott', 'Matteo Thun', 'Corvus Corax teapot', '1982'],
  ['68268133', 'CHSDM-E54161F7E98F2-000001', 'Hella Jongerius', 'Red White vase', '1998'],
  ['18635341', 'CHSDM-192518_01', 'Betty Woodman', 'Vase from Trio of Toy Soldiers', '1989'],
  ['18635343', 'CHSDM-192519_02', 'Betty Woodman', 'Vase from Trio of Toy Soldiers', '1989'],
  ['18800249', 'CHSDM-1982-8-1EllenMcDermott', 'Wilhelm Kåge for Gustavsberg', 'Argenta dish', 'c. 1940'],
  ['18805045', 'CHSDM-0D560EA0AD6E2-000001', 'Luigi Colani for Rosenthal', 'Drop creamer', '1971'],
  ['18694625', 'CHSDM-2011-20-5ab-6abEllenMcDermott', 'Eva Zeisel for Schramberg', '“Gobelin 13” tea set', '1928–30'],
  ['18668327', 'CHSDM-9C2DEE639D172-000001', 'Theodor Bogler, Velten-Vordamm', 'Pot', 'c. 1930'],
  ['18694717', 'CHSDM-D7A74882EF222-000001', 'Hedwig Bollhagen, Velten-Vordamm', 'Vase', 'c. 1930'],
  ['18464441', 'CHSDM-1968-146-1v1EllenMcDermott', 'Gio Ponti for Richard-Ginori', 'Geometria bowl', '1923'],
  ['18464443', 'CHSDM-1968-146-2EllenMcDermott', 'Gio Ponti for Richard-Ginori', 'Il Pellegrino di Montesanto bowl', '1924'],
  ['18504657', 'CHSDM-CHP829', 'Viktor Schreckengost, Cowan Pottery', 'The New Yorker (Jazz) bowl', '1931'],
  ['18694939', 'CHSDM-CA7A9773134F2-000001', 'Margarete Marks, Haël Workshops', 'Bowl', 'c. 1930'],
  ['18668131', 'CHSDM-11BA193F15582-000001', 'Marcello Fantoni', 'Vase', '1950s'],
  ['18653345', 'CHSDM-73CDB0E39AD12_04', 'Eva Zeisel for Schramberg', 'Vase, “Scotland” decoration', 'c. 1930'],
];
const CH_C = [
  ['18799935', 'CHSDM-71549B73CCAE2_02', 'Gertrud and Otto Natzler', 'Bowl', '1962'],
  ['18628853', 'CHSDM-6DB7D27C5A342_02', 'Gertrud and Otto Natzler', 'Bowl with handle', '1939'],
  ['51589109', 'CHSDM-7616-1-2013MattFlynn', 'Gertrud and Otto Natzler', 'Pot', 'c. 1945'],
  ['18482365', 'CHSDM-A5F8FF838EF92_02', 'Gertrud and Otto Natzler', 'Vase', '1946'],
  ['18635711', 'CHSDM-FA59694DB65D2-000001', 'Gertrud and Otto Natzler', 'Bottle', '1966'],
  ['18504597', 'CHSDM-38E1FF931D0D2-000001', 'Edwin and Mary Scheier', 'Bowl', '1954'],
  ['18639803', 'CHSDM-1992-23-1MattFlynn', 'Edwin and Mary Scheier', 'Bowl', 'c. 1955–59'],
  ['18649781', 'CHSDM-CF917C92DF0C2-000001', 'Glidden Parker, Glidden Pottery', 'Bowl', 'c. 1950'],
  ['18420119', 'CHSDM-3E3218ADEB552-000001', 'Fong Chow', 'Vase', '1956'],
  ['18420121', 'CHSDM-120298_04', 'Fong Chow', 'Vase', '1956'],
  ['18800623', 'CHSDM-FAB9585D0BC52-000001', 'Stig Lindberg', 'Vase', '1980'],
  ['18701045', 'CHSDM-AD82FA3B01E52-000001', 'Roy McMakin for Heath Ceramics', 'Bud vase', '2003'],
  ['18805043', 'CHSDM-CAC2B140A4DB2-000001', 'Walter Gropius for Rosenthal', 'TAC teapot', '1969'],
  ['18635707', 'CHSDM-D1385E6BCD922_02', 'Bernard Leach', 'Tree of Life vase', 'c. 1958'],
  ['18800177', 'CHSDM-1598C9F683FA2-000001', 'Friedl Holzer-Kjellberg for Arabia', 'Rice-porcelain bowl', 'c. 1950'],
  ['18434229', 'CHSDM-4B2A167EDD442-000001', 'Émile Decoeur', 'Bowl', '1940–50'],
  ['18504655', 'CHSDM-868B036EC1822-000001', 'Lucy Martin Lewis, Acoma Pueblo', 'Pot', 'c. 1950'],
  ['18638359', 'CHSDM-1992-10-1abEllenMcDermott', 'Hermann Gretsch for Arzberg', 'Teapot', '1930–31'],
  ['68268567', 'CHSDM-A423F64517C22-000001', 'Ladislav Sutnar', 'Teapot', 'c. 1929'],
  ['18636385', 'CHSDM-C7BBFD20CCEF2-000001', 'Russel Wright', 'American Modern teapot', 'c. 1952'],
];

const VAM = { museum: 'Victoria and Albert Museum, London', short: 'the V&A' };
const MET = { museum: 'The Metropolitan Museum of Art, New York', short: 'The Met' };
const CH = { museum: 'Cooper Hewitt, New York', short: 'the Cooper Hewitt' };
const row = ([id, img, artist, title, year]) => ({
  id, artist, title, year, ...VAM,
  image: `https://framemark.vam.ac.uk/collections/${img}/full/!900,900/0/default.jpg`,
  url: `https://collections.vam.ac.uk/item/${id}/`,
});
// The Met's image server won't let a page read a photo's colours (its redirect has no cross-site
// permission), so each piece's colour is worked out ahead of time, the same way backdrop.js does it.
const MET_TINT = {
  '19874': [217, 177, 79],
  '20358': [180, 97, 55],
  '19876': [136, 22, 46],
  '19873': [107, 36, 35],
  '20357': [180, 129, 108],
  '19875': [22, 54, 69],
  '19879': [255, 255, 255],
  '20154': [103, 75, 25],
  '19878': [155, 114, 91],
  '20145': [162, 87, 30],
  '19877': [129, 97, 70],
  '716909': [118, 83, 62],
  '670806': [51, 101, 113],
  '823195': [211, 121, 29],
  '658718': [32, 135, 139],
  '239487': [132, 87, 66],
  '210899': [157, 110, 3],
  '207713': [193, 157, 84],
  '63148': [204, 109, 68],
  '63180': [179, 107, 68],
  '902199': [114, 59, 46],
  '827671': [90, 66, 40],
  '62607': [208, 165, 67],
  '45432': [255, 255, 255],
  '851661': [255, 255, 255],
  '42465': [194, 175, 140],
  '50233': [143, 116, 88],
  '48117': [120, 81, 56],
};
const metRow = ([id, img, artist, title, year]) => ({
  id: `met-${id}`, artist, title, year, ...MET, tint: MET_TINT[id],
  image: `https://images.metmuseum.org/CRDImages/${img}`,
  url: `https://www.metmuseum.org/art/collection/search/${id}`,
});
const chRow = ([id, img, artist, title, year]) => ({
  id: `ch-${id}`, artist, title, year, ...CH,
  image: `https://ids.si.edu/ids/deliveryService?id=${img}&max_w=1200`,
  url: `https://collection.cooperhewitt.org/objects/${id}/`,
});
// Which museum a piece (or a saved piece, which keeps only its link) comes from.
export const museumOf = (p) => {
  const u = p?.url || '';
  return /metmuseum\.org/.test(u) ? MET : /cooperhewitt\.org/.test(u) ? CH : VAM;
};
export const QUIRKY = [...Q.map(row), ...MET_Q.map(metRow), ...CH_Q.map(chRow)];
export const CALM = [...P.map(row), ...MET_C.map(metRow), ...CH_C.map(chRow)];
export const PIECES = [...QUIRKY, ...CALM];

// A step that shares no factor with the list length, so every piece comes round
// once per cycle and makers don't bunch up.
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const stepFor = (n) => { let s = 41; while (gcd(s, n) !== 1) s++; return s; };
const pick = (list, k) => { const n = list.length; return list[(((k * stepFor(n)) % n) + n) % n]; };

// Three days in four bring a quirky, flamboyant piece; the fourth, a quieter one.
// From 23 Dec 2026 (when The Met and then the Cooper Hewitt joined) pieces not yet shown come first, in this order, with
// makers alternating; after that the full lists cycle as before. Bold pieces three days in four,
// a quieter one on the fourth.
const FROM = Math.floor(Date.parse('2026-12-23T00:00:00Z') / 864e5);
const FIRST_Q = [
  'met-19874', 'ch-18631867', 'met-670806', 'ch-18635341', 'met-20358', 'ch-18464441', 'O77990',
  'ch-68268133', 'met-19876', 'ch-404734449', 'O83515', 'ch-18504657', 'met-19873', 'ch-18694717',
  'O132609', 'ch-18635343', 'met-20357', 'ch-18805045', 'O151773', 'ch-18694625', 'met-19875',
  'ch-18668131', 'O1725551', 'ch-18802757', 'met-19879', 'ch-18800249', 'O341754', 'ch-18464443',
  'met-20154', 'ch-18694939', 'O1241465', 'ch-18668327', 'met-19878', 'ch-18653345', 'O79796',
  'met-20145', 'O141720', 'met-19877', 'met-207713', 'met-716909', 'met-823195', 'O150349',
  'O12493', 'met-658718', 'met-239487', 'met-210899',
];
const FIRST_C = [
  'met-63148', 'ch-18799935', 'met-45432', 'ch-18635707', 'met-42465', 'ch-18800177', 'met-902199',
  'ch-18504597', 'met-827671', 'ch-18628853', 'met-62607', 'ch-18420119', 'met-48117', 'ch-18805043',
  'ch-18504655', 'met-63180', 'ch-51589109', 'met-851661', 'ch-18434229', 'met-50233',
  'ch-18800623', 'O19254', 'ch-18649781', 'O19247', 'ch-18482365', 'O19255', 'ch-18638359',
  'O19249', 'ch-18639803', 'O19256', 'ch-18420121', 'O19252', 'ch-18701045', 'O19248',
  'ch-18635711', 'O1278331', 'ch-68268567', 'O1278330', 'ch-18636385', 'O1278329', 'O1278326',
  'O19649', 'O19645', 'O19653', 'O1192588', 'O155532', 'O145681', 'O154725',
  'O19568', 'O1325823', 'O1486317', 'O1459729', 'O19324', 'O1370001', 'O1257304',
  'O1370002', 'O1300082', 'O1300080', 'O1300076',
];
const byId = new Map([...QUIRKY, ...CALM].map((p) => [p.id, p]));

export function pieceOfTheDay(isoDate) {
  const day = Math.floor(Date.parse(isoDate + 'T00:00:00Z') / 864e5);
  const calm = day % 4 === 3;
  if (day >= FROM) {
    // how many calm (or bold) days there have been from FROM up to today, counting today
    const calmUpTo = (d) => Math.floor((d + 1) / 4), boldUpTo = (d) => d + 1 - calmUpTo(d);
    const k = calm ? calmUpTo(day) - calmUpTo(FROM - 1) - 1 : boldUpTo(day) - boldUpTo(FROM - 1) - 1;
    const first = calm ? FIRST_C : FIRST_Q;
    if (k >= 0 && k < first.length) return byId.get(first[k]);
    return calm ? pick(CALM, Math.floor(day / 4)) : pick(QUIRKY, day - Math.floor(day / 4) + 16);
  }
  return calm ? pick(CALM, Math.floor(day / 4)) : pick(QUIRKY, day - Math.floor(day / 4) + 16);
}
