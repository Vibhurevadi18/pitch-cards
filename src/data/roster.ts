/* Real players, clubs as of 25 December 2026, loans at the club they play for.
   Overalls follow EA's published FC 27 ratings (checked 2026-12-15), except Bellingham, who stays 97 on purpose, Neymar, who is not in EA's list, and Sunil Chhetri (85) and Dean Huijsen (87), set by the owner.
   The other attributes are this game's own: each line gives an archetype and a level, and the
   rating engine (src/engine/ratings.ts) generates every attribute from those.
   Birth dates and heights are in bio.ts: the age shown comes from there, the age here only shapes the attributes.
   Format:  name | club | nation | positions | archetype | level | age | foot | weak foot | skill moves | playstyles (+ = PlayStyle+)
   Archetypes: GK GKs(sweeper) CBs(stopper) CBb(ball-playing) FBa(attacking full-back) FBp(playmaking full-back) FBd(defensive full-back)
               DMd(destroyer) DMp(deep playmaker) CMb(box-to-box) CMp(playmaker) AM(creator) Wp(pace winger)
               Wi(inside forward) STp(poacher) STt(target man) STc(complete forward) STs(speed striker) */
export const ROSTER = `
Erling Haaland|Manchester City|Norway|ST|STp|91|25|L|3|3|Power Shot+,Acrobatic,Bruiser
Phil Foden|Manchester City|England|CAM/RW|AM|86|25|L|4|4|Finesse Shot,Technical,Tiki Taka
Rodri|Barcelona|Spain|CDM|DMp|90|29|R|4|3|Tiki Taka+,Intercept,Long Ball Pass,Press Proven
Rúben Dias|Manchester City|Portugal|CB|CBs|87|28|R|3|2|Block+,Aerial,Anticipate
Joško Gvardiol|Manchester City|Croatia|CB/LB|CBb|85|24|L|3|3|Anticipate,Long Ball Pass
Jérémy Doku|Manchester City|Belgium|LW/RW|Wp|84|24|R|3|5|Rapid+,Trickster,Quick Step
Bernardo Silva|Real Madrid|Portugal|CM/RW|CMp|84|31|L|3|4|Tiki Taka+,Technical,Relentless
Omar Marmoush|Tottenham Hotspur|Egypt|ST/LW|STs|82|27|R|4|4|Rapid,Finesse Shot,Dead Ball
Tijjani Reijnders|Al Qadsiah|Netherlands|CM|CMb|84|27|R|4|4|Relentless,Incisive Pass
Rayan Cherki|Manchester City|France|CAM/RW|AM|86|22|R|5|5|Trickster+,Finesse Shot,Technical
Gianluigi Donnarumma|Manchester City|Italy|GK|GK|89|27|R|3|1|Far Reach+,Footwork
Rayan Aït-Nouri|Manchester City|Algeria|LB|FBa|81|24|L|3|4|Trickster,Rapid
Savinho|Tottenham Hotspur|Brazil|RW|Wp|80|21|L|3|5|Rapid,Trickster
Mateo Kovačić|Manchester City|Croatia|CM|CMp|81|31|R|4|4|Press Proven+,Tiki Taka
Nico González|Newcastle United|Spain|CDM|DMp|81|24|R|3|3|Intercept,Long Ball Pass
John Stones|Inter|England|CB/CDM|CBb|82|31|R|3|3|Long Ball Pass,Anticipate
Abdukodir Khusanov|Manchester City|Uzbekistan|CB|CBs|82|21|R|3|2|Quick Step,Bruiser
Matheus Nunes|Manchester City|Portugal|RB/CM|CMb|83|27|R|3|4|Relentless,Rapid
Bukayo Saka|Arsenal|England|RW|Wi|89|24|L|4|4|Finesse Shot+,Whipped Pass,Trickster
Martin Ødegaard|Arsenal|Norway|CAM|AM|86|27|L|4|4|Incisive Pass+,Technical,Press Proven
Declan Rice|Arsenal|England|CM/CDM|CMb|89|27|R|3|3|Relentless+,Dead Ball,Intercept
William Saliba|Arsenal|France|CB|CBb|88|24|R|3|2|Anticipate+,Jockey,Block
Gabriel Magalhães|Arsenal|Brazil|CB|CBs|89|28|L|3|2|Aerial+,Bruiser,Block
Jurriën Timber|Arsenal|Netherlands|RB/CB|FBd|84|24|R|3|3|Jockey,Press Proven
David Raya|Arsenal|Spain|GK|GKs|88|30|R|4|1|Far Reach,Footwork,Cross Claimer
Gabriel Martinelli|Al Hilal|Brazil|LW|Wp|80|24|R|3|4|Rapid,Relentless
Kai Havertz|Arsenal|Germany|ST/CAM|STc|81|26|L|3|4|Aerial,First Touch
Viktor Gyökeres|Arsenal|Sweden|ST|STt|86|27|R|3|3|Power Shot+,Bruiser,Rapid
Martín Zubimendi|Arsenal|Spain|CDM|DMp|84|26|R|3|3|Tiki Taka,Intercept+,Press Proven
Eberechi Eze|Arsenal|England|CAM/LW|AM|84|27|R|5|4|Finesse Shot,Trickster,Dead Ball
Leandro Trossard|Beşiktaş|Belgium|LW/ST|Wi|82|31|R|5|4|Finesse Shot,Technical
Mikel Merino|Arsenal|Spain|CM/ST|CMb|83|29|L|3|3|Aerial,Relentless
Riccardo Calafiori|Arsenal|Italy|LB/CB|CBb|82|23|L|3|3|Long Ball Pass,Bruiser
Ben White|Arsenal|England|RB/CB|FBd|81|28|R|3|3|Jockey,Press Proven
Noni Madueke|Arsenal|England|RW|Wp|80|23|L|3|4|Rapid,Trickster
Piero Hincapié|Arsenal|Ecuador|CB/LB|CBb|84|24|L|3|2|Jockey,Quick Step
Mohamed Salah|Trabzonspor|Egypt|RW|Wi|89|33|L|3|4|Finesse Shot+,Rapid,Incisive Pass
Virgil van Dijk|Liverpool|Netherlands|CB|CBb|88|34|R|3|2|Aerial+,Anticipate,Long Ball Pass
Alisson|Liverpool|Brazil|GK|GKs|88|33|R|3|1|Footwork+,Far Reach
Dominik Szoboszlai|Liverpool|Hungary|CM/CAM|CMb|86|25|R|4|4|Power Shot,Relentless,Dead Ball
Alexis Mac Allister|Liverpool|Argentina|CM|CMp|84|27|R|3|4|Tiki Taka,Press Proven,Incisive Pass
Ryan Gravenberch|Liverpool|Netherlands|CDM/CM|DMp|85|23|R|3|4|Press Proven,Long Ball Pass,Intercept
Florian Wirtz|Liverpool|Germany|CAM|AM|86|22|R|4|4|Incisive Pass+,Technical,Finesse Shot
Alexander Isak|Liverpool|Sweden|ST|STc|86|26|R|4|4|Finesse Shot+,Rapid,First Touch
Hugo Ekitike|Liverpool|France|ST|STs|85|23|R|3|4|Rapid,Technical
Cody Gakpo|Liverpool|Netherlands|LW|Wi|82|26|R|4|4|Finesse Shot,Power Shot
Ibrahima Konaté|Real Madrid|France|CB|CBs|84|26|R|3|2|Bruiser,Quick Step
Jeremie Frimpong|Liverpool|Netherlands|RB/RWB|FBa|81|25|R|3|4|Rapid+,Quick Step
Milos Kerkez|Liverpool|Hungary|LB|FBa|81|22|L|3|3|Relentless,Whipped Pass
Andy Robertson|Tottenham Hotspur|Scotland|LB|FBa|80|31|L|3|3|Whipped Pass+,Relentless
Curtis Jones|Inter|England|CM|CMp|80|24|R|4|4|Tiki Taka,Press Proven
Federico Chiesa|Liverpool|Italy|RW/LW|Wp|80|28|R|4|4|Rapid,Trickster
Cole Palmer|Chelsea|England|CAM/RW|AM|87|23|L|4|4|Finesse Shot+,Dead Ball,Incisive Pass
Enzo Fernández|Manchester City|Argentina|CM|CMp|86|24|R|4|4|Incisive Pass,Long Ball Pass
Moisés Caicedo|Chelsea|Ecuador|CDM|DMd|87|24|R|3|3|Intercept+,Relentless,Bruiser
Reece James|Chelsea|England|RB|FBa|84|26|R|4|3|Whipped Pass+,Dead Ball
Marc Cucurella|Real Madrid|Spain|LB|FBd|85|27|L|3|3|Relentless,Jockey
Levi Colwill|Chelsea|England|CB|CBb|80|22|L|3|2|Long Ball Pass,Anticipate
Robert Sánchez|Como|Spain|GK|GKs|80|28|R|3|1|Footwork
João Pedro|Chelsea|Brazil|ST/CAM|STc|83|24|R|4|4|First Touch,Technical
Pedro Neto|Chelsea|Portugal|LW/RW|Wp|81|25|L|3|4|Rapid,Whipped Pass
Estêvão|Chelsea|Brazil|RW|Wi|80|18|L|4|5|Trickster,Finesse Shot
Liam Delap|Nottingham Forest|England|ST|STt|77|22|R|3|3|Bruiser,Power Shot
Wesley Fofana|Chelsea|France|CB|CBs|79|25|R|3|2|Bruiser
Alejandro Garnacho|Aston Villa|Argentina|LW|Wp|77|21|R|3|4|Rapid,Trickster
Bruno Fernandes|Manchester United|Portugal|CAM/CM|AM|89|31|R|4|4|Incisive Pass+,Dead Ball,Relentless
Bryan Mbeumo|Manchester United|Cameroon|RW/ST|Wi|84|26|L|4|4|Finesse Shot,Dead Ball
Matheus Cunha|Manchester United|Brazil|CF/CAM|STc|84|26|R|4|4|Technical,Power Shot
Benjamin Šeško|Manchester United|Slovenia|ST|STt|82|22|R|3|3|Power Shot,Aerial
Lisandro Martínez|Manchester United|Argentina|CB|CBb|82|28|L|3|3|Long Ball Pass,Bruiser
Matthijs de Ligt|Manchester United|Netherlands|CB|CBs|82|26|R|3|2|Aerial,Block
Leny Yoro|Manchester United|France|CB|CBs|78|20|R|3|2|Anticipate
Kobbie Mainoo|Manchester United|England|CM|CMp|81|20|R|3|4|Press Proven,Technical
Manuel Ugarte|Manchester United|Uruguay|CDM|DMd|77|24|R|3|3|Intercept,Relentless
Diogo Dalot|Manchester United|Portugal|RB/LB|FBa|78|26|R|3|3|Relentless
Amad Diallo|Manchester United|Ivory Coast|RW|Wi|79|23|L|3|4|Trickster,Finesse Shot
Casemiro|Inter Miami|Brazil|CDM|DMd|83|33|R|3|3|Bruiser,Intercept,Long Ball Pass
Mason Mount|Manchester United|England|CAM/CM|AM|78|26|R|4|4|Press Proven
Mohammed Kudus|Tottenham Hotspur|Ghana|RW/CAM|Wi|81|25|L|4|4|Trickster,Power Shot
Xavi Simons|Tottenham Hotspur|Netherlands|CAM/LW|AM|81|22|R|4|4|Rapid,Incisive Pass
Cristian Romero|Atlético Madrid|Argentina|CB|CBs|82|27|R|3|2|Bruiser+,Anticipate
Micky van de Ven|Tottenham Hotspur|Netherlands|CB|CBs|81|24|L|3|2|Rapid+,Quick Step
Guglielmo Vicario|Juventus|Italy|GK|GK|80|29|R|3|1|Far Reach
Pedro Porro|Tottenham Hotspur|Spain|RB|FBa|83|26|R|4|3|Whipped Pass,Dead Ball
Dominic Solanke|Tottenham Hotspur|England|ST|STc|79|28|R|3|3|Aerial
Destiny Udogie|Tottenham Hotspur|Italy|LB|FBa|79|23|L|3|3|Rapid
João Palhinha|Benfica|Portugal|CDM|DMd|82|30|R|3|2|Intercept+,Bruiser,Block
James Maddison|Tottenham Hotspur|England|CAM|AM|82|29|R|4|4|Dead Ball+,Incisive Pass
Randal Kolo Muani|Juventus|France|ST|STs|77|27|R|3|4|Rapid
Bruno Guimarães|Arsenal|Brazil|CM|CMp|86|28|R|4|4|Tiki Taka,Press Proven,Relentless
Sandro Tonali|Tottenham Hotspur|Italy|CM/CDM|CMb|85|25|R|3|3|Long Ball Pass,Relentless
Anthony Gordon|Barcelona|England|LW|Wp|82|24|R|3|4|Rapid,Relentless
Nick Woltemade|Juventus|Germany|ST|STt|80|23|R|3|4|Aerial,First Touch
Sven Botman|Newcastle United|Netherlands|CB|CBb|81|26|L|3|2|Aerial
Nick Pope|Newcastle United|England|GK|GK|78|33|R|2|1|Cross Claimer
Kieran Trippier|Wolves|England|RB|FBa|77|35|R|4|3|Whipped Pass+,Dead Ball
Joelinton|Newcastle United|Brazil|CM/LW|CMb|80|29|R|3|3|Bruiser,Relentless
Ollie Watkins|Al Hilal|England|ST|STc|83|30|R|4|3|Rapid,Finesse Shot
Emiliano Martínez|Chelsea|Argentina|GK|GK|85|33|R|3|1|Far Reach+,Cross Claimer
Youri Tielemans|Manchester United|Belgium|CM|CMp|83|28|R|4|4|Dead Ball,Long Ball Pass
John McGinn|Aston Villa|Scotland|CM|CMb|83|31|L|3|3|Relentless,Press Proven
Morgan Rogers|Chelsea|England|CAM/LW|AM|84|23|R|4|4|Technical,Rapid
Boubacar Kamara|Aston Villa|France|CDM|DMd|84|26|R|3|3|Intercept
Ezri Konsa|Arsenal|England|CB|CBs|84|28|R|3|2|Jockey
Pau Torres|Aston Villa|Spain|CB|CBb|81|28|L|3|2|Long Ball Pass
Kaoru Mitoma|Brighton|Japan|LW|Wp|81|28|R|4|4|Technical,Rapid
Carlos Baleba|Manchester United|Cameroon|CDM|DMd|80|21|L|3|3|Relentless,Intercept
Danny Welbeck|Chelsea|England|ST|STc|80|35|R|4|3|First Touch
Morgan Gibbs-White|Nottingham Forest|England|CAM|AM|83|25|R|4|4|Incisive Pass,Technical
Chris Wood|Nottingham Forest|New Zealand|ST|STt|81|34|R|3|2|Aerial+,Power Header
Murillo|Nottingham Forest|Brazil|CB|CBb|82|23|L|3|2|Long Ball Pass
Elliot Anderson|Manchester City|England|CM|CMb|84|23|R|3|4|Relentless
Jean-Philippe Mateta|Crystal Palace|France|ST|STt|81|28|R|3|3|Power Shot
Marc Guéhi|Manchester City|England|CB|CBs|85|25|R|3|2|Block,Anticipate
Adam Wharton|Crystal Palace|England|CM|DMp|82|21|L|3|3|Long Ball Pass,Tiki Taka
Daniel Muñoz|Nottingham Forest|Colombia|RWB/RB|FBa|82|29|R|3|3|Relentless
Jarrod Bowen|West Ham United|England|RW/ST|Wi|83|28|L|4|3|Finesse Shot
Lucas Paquetá|Flamengo|Brazil|CAM/CM|AM|80|28|L|4|4|Technical,Trickster
Antoine Semenyo|Manchester City|Ghana|RW|Wp|85|26|R|4|4|Power Shot,Rapid
Jordan Pickford|Everton|England|GK|GK|85|31|L|3|1|Far Reach
Jack Grealish|Everton|England|LW|Wi|82|30|R|3|4|Trickster,Technical
Iliman Ndiaye|Manchester City|Senegal|LW/CAM|Wp|82|25|R|3|4|Trickster
Alex Iwobi|Fulham|Nigeria|CAM/RW|AM|80|29|R|3|4|Press Proven
Kylian Mbappé|Real Madrid|France|ST/LW|STs|96|27|R|4|5|Rapid+,Finesse Shot+,Quick Step
Vinícius Júnior|Real Madrid|Brazil|LW|Wp|91|25|R|4|5|Rapid+,Trickster+,Finesse Shot
Jude Bellingham|Real Madrid|England|CAM/CM|CMb|97|22|R|4|4|Relentless+,Technical,Power Shot
Federico Valverde|Real Madrid|Uruguay|CM/RB|CMb|88|27|R|4|3|Relentless+,Power Shot+,Long Ball Pass
Aurélien Tchouaméni|Real Madrid|France|CDM|DMd|84|26|R|3|3|Intercept,Long Ball Pass,Aerial
Eduardo Camavinga|Real Madrid|France|CM/LB|CMb|81|23|L|3|4|Press Proven,Relentless
Rodrygo|Real Madrid|Brazil|RW/LW|Wi|85|25|R|4|4|Finesse Shot+,Technical,Quick Step
Arda Güler|Real Madrid|Turkey|CAM|AM|83|21|L|3|4|Dead Ball+,Incisive Pass+,Finesse Shot
Yan Diomande|Real Madrid|Ivory Coast|LW/RW|Wi|84|19|R|4|5|Rapid+,Trickster+,Finesse Shot
Thibaut Courtois|Real Madrid|Belgium|GK|GK|90|33|L|3|1|Far Reach+,Footwork,Cross Claimer
Éder Militão|Real Madrid|Brazil|CB|CBs|84|28|R|3|2|Bruiser,Quick Step
Antonio Rüdiger|Real Madrid|Germany|CB|CBs|83|32|R|3|2|Bruiser+,Block
Dean Huijsen|Real Madrid|Spain|CB|CBb|87|20|R|3|2|Long Ball Pass,Anticipate
Trent Alexander-Arnold|Real Madrid|England|RB|FBp|84|27|R|4|4|Long Ball Pass+,Dead Ball+,Whipped Pass+
Álvaro Carreras|Real Madrid|Spain|LB|FBa|81|22|L|3|3|Relentless
Franco Mastantuono|Fiorentina|Argentina|RW/CAM|Wi|77|18|L|4|4|Trickster,Dead Ball
Lamine Yamal|Barcelona|Spain|RW|Wi|95|18|L|4|5|Finesse Shot+,Trickster+,Incisive Pass+,Technical
Robert Lewandowski|Chicago Fire|Poland|ST|STp|84|37|R|4|4|Finesse Shot+,Acrobatic,First Touch
Raphinha|Barcelona|Brazil|LW/RW|Wi|89|29|L|4|4|Dead Ball+,Finesse Shot,Relentless
Pedri|Barcelona|Spain|CM|CMp|91|23|R|4|4|Tiki Taka+,Technical,Incisive Pass
Frenkie de Jong|Barcelona|Netherlands|CM|CMp|86|28|R|3|4|Press Proven+,Tiki Taka
Gavi|Barcelona|Spain|CM|CMb|83|21|R|3|4|Relentless,Press Proven
Dani Olmo|Barcelona|Spain|CAM/ST|AM|84|27|R|4|4|Technical,Incisive Pass
Fermín López|Barcelona|Spain|CAM/CM|AM|84|22|R|4|3|Relentless,Finesse Shot
Jules Koundé|Barcelona|France|RB/CB|FBd|85|27|R|3|3|Quick Step,Jockey
Pau Cubarsí|Barcelona|Spain|CB|CBb|86|18|R|3|2|Long Ball Pass+,Anticipate
Ronald Araújo|Liverpool|Uruguay|CB|CBs|80|26|R|3|2|Rapid,Bruiser
Alejandro Balde|Barcelona|Spain|LB|FBa|82|22|L|3|3|Rapid
Joan García|Barcelona|Spain|GK|GK|86|24|R|3|1|Far Reach
Marcus Rashford|Manchester United|England|LW|Wp|82|28|R|4|4|Power Shot,Rapid
Ferran Torres|Paris Saint-Germain|Spain|ST/LW|STp|84|25|R|4|3|Finesse Shot
Antoine Griezmann|Orlando City|France|ST/CAM|STc|84|34|L|4|4|Incisive Pass,Dead Ball,Finesse Shot
Julián Álvarez|Atlético Madrid|Argentina|ST|STc|86|25|R|4|4|Relentless,Finesse Shot,Dead Ball
Jan Oblak|Atlético Madrid|Slovenia|GK|GK|88|33|R|3|1|Far Reach,Footwork+
Koke|Atlético Madrid|Spain|CM|CMp|81|33|R|3|3|Long Ball Pass
Marcos Llorente|Atlético Madrid|Spain|RB/CM|CMb|84|30|R|3|3|Relentless+,Rapid
José María Giménez|Deportivo La Coruña|Uruguay|CB|CBs|82|30|R|3|2|Aerial,Bruiser
Robin Le Normand|Atlético Madrid|Spain|CB|CBs|81|29|R|3|2|Block
Álex Baena|Atlético Madrid|Spain|LW/CAM|AM|83|24|R|3|4|Incisive Pass,Dead Ball
Alexander Sørloth|Atlético Madrid|Norway|ST|STt|83|30|L|3|3|Aerial,Power Shot
Nico Williams|Athletic Club|Spain|LW|Wp|84|23|R|4|4|Rapid+,Trickster
Iñaki Williams|Athletic Club|Ghana|RW/ST|Wp|80|31|R|3|3|Rapid
Unai Simón|Athletic Club|Spain|GK|GKs|85|28|R|3|1|Footwork
Oihan Sancet|Athletic Club|Spain|CAM|AM|82|25|R|3|4|Technical
Mikel Oyarzabal|Real Sociedad|Spain|ST/LW|STc|84|28|L|4|3|Finesse Shot,First Touch
Takefusa Kubo|Real Sociedad|Japan|RW|Wi|80|24|L|3|4|Trickster,Technical
Isco|Real Betis|Spain|CAM|AM|82|33|R|4|4|Technical,Tiki Taka
Antony|Real Betis|Brazil|RW|Wi|81|25|L|3|5|Trickster
Dani Parejo|Villarreal|Spain|CM|CMp|80|36|R|4|3|Long Ball Pass+,Dead Ball
Lautaro Martínez|Inter|Argentina|ST|STc|87|28|R|4|4|Finesse Shot,Acrobatic,Relentless
Marcus Thuram|Inter|France|ST|STc|85|28|R|3|4|Rapid,Bruiser
Nicolò Barella|Inter|Italy|CM|CMb|87|28|R|3|4|Relentless+,Press Proven,Incisive Pass
Hakan Çalhanoğlu|Inter|Turkey|CDM/CM|DMp|85|31|R|4|4|Dead Ball+,Long Ball Pass+
Alessandro Bastoni|Inter|Italy|CB|CBb|86|26|L|3|3|Long Ball Pass,Anticipate
Federico Dimarco|Inter|Italy|LWB|FBa|86|28|L|3|3|Whipped Pass+,Dead Ball
Yann Sommer|Club Brugge|Switzerland|GK|GK|84|37|R|3|1|Far Reach
Denzel Dumfries|Real Madrid|Netherlands|RWB|FBa|83|29|R|3|3|Relentless,Aerial
Henrikh Mkhitaryan|Inter|Armenia|CM|CMp|81|36|R|4|4|Tiki Taka
Davide Frattesi|Lazio|Italy|CM|CMb|80|26|R|3|3|Relentless
Manuel Akanji|Inter|Switzerland|CB|CBb|83|30|R|3|2|Anticipate
Francesco Acerbi|Inter|Italy|CB|CBs|80|37|L|3|2|Block
Rafael Leão|Galatasaray|Portugal|LW|Wp|83|26|R|3|5|Rapid+,Trickster
Christian Pulisic|AC Milan|USA|RW/CAM|Wi|83|27|R|4|4|Rapid,Finesse Shot
Mike Maignan|AC Milan|France|GK|GKs|87|30|R|4|1|Far Reach,Footwork,Cross Claimer
Luka Modrić|AC Milan|Croatia|CM|CMp|83|40|R|4|4|Tiki Taka+,Incisive Pass,Trivela
Adrien Rabiot|AC Milan|France|CM|CMb|84|30|L|3|3|Relentless
Youssouf Fofana|Sevilla|France|CDM|DMd|80|26|R|3|3|Intercept
Fikayo Tomori|AC Milan|England|CB|CBs|80|28|R|3|2|Rapid
Santiago Giménez|Porto|Mexico|ST|STp|78|24|R|3|3|Acrobatic
Christopher Nkunku|RB Leipzig|France|CF/CAM|STc|80|28|R|4|4|Technical
Dušan Vlahović|Beşiktaş|Serbia|ST|STt|81|25|L|3|3|Power Shot,Dead Ball
Kenan Yıldız|Juventus|Turkey|LW|Wi|84|20|R|4|4|Finesse Shot,Technical
Teun Koopmeiners|Juventus|Netherlands|CM|CMb|78|27|L|3|3|Long Ball Pass,Power Shot
Gleison Bremer|Juventus|Brazil|CB|CBs|85|28|R|3|2|Bruiser,Anticipate
Manuel Locatelli|Juventus|Italy|CDM|DMp|84|27|R|3|3|Long Ball Pass
Michele Di Gregorio|Bournemouth|Italy|GK|GK|80|28|R|3|1|Far Reach
Jonathan David|Atlético Madrid|Canada|ST|STp|80|25|R|4|3|Finesse Shot,Rapid
Francisco Conceição|Juventus|Portugal|RW|Wp|80|23|L|3|5|Trickster+
Khéphren Thuram|Juventus|France|CM|CMb|81|24|R|3|3|Relentless
Kevin De Bruyne|Napoli|Belgium|CAM/CM|CMp|85|34|R|5|4|Incisive Pass+,Long Ball Pass+,Dead Ball+,Whipped Pass
Scott McTominay|Napoli|Scotland|CM|CMb|85|29|R|3|3|Relentless,Aerial,Power Shot
Stanislav Lobotka|Napoli|Slovakia|CDM|DMp|83|31|R|3|3|Tiki Taka+,Press Proven
André-Frank Zambo Anguissa|Napoli|Cameroon|CM|CMb|82|30|R|3|3|Bruiser,Press Proven
Rasmus Højlund|Napoli|Denmark|ST|STs|78|22|L|3|3|Rapid,Power Shot
Romelu Lukaku|Fenerbahçe|Belgium|ST|STt|82|32|L|3|3|Bruiser+,Power Shot
Giovanni Di Lorenzo|Napoli|Italy|RB|FBd|82|32|R|3|3|Jockey
Alessandro Buongiorno|Napoli|Italy|CB|CBs|81|26|L|3|2|Anticipate
Ademola Lookman|Atlético Madrid|Nigeria|LW|Wi|83|28|R|4|4|Finesse Shot,Rapid
Charles De Ketelaere|Atalanta|Belgium|CAM/ST|AM|81|24|L|3|4|Technical
Paulo Dybala|Roma|Argentina|CF/CAM|AM|84|32|L|3|4|Dead Ball+,Finesse Shot
Manu Koné|Roma|France|CM|CMb|81|24|R|3|4|Press Proven
Mile Svilar|Roma|Serbia|GK|GK|85|26|L|3|1|Far Reach
Evan Ndicka|Roma|Ivory Coast|CB|CBs|83|26|L|3|2|Block
Mattia Zaccagni|Lazio|Italy|LW|Wi|82|30|R|3|4|Finesse Shot
Harry Kane|Bayern Munich|England|ST|STc|91|32|R|5|3|Power Shot+,Incisive Pass+,Dead Ball,Long Ball Pass
Jamal Musiala|Bayern Munich|Germany|CAM|AM|88|22|R|4|5|Technical+,Trickster,Rapid
Joshua Kimmich|Bayern Munich|Germany|CDM/RB|DMp|89|30|R|4|3|Long Ball Pass+,Dead Ball,Incisive Pass
Michael Olise|Bayern Munich|France|RW|Wi|90|24|L|4|5|Incisive Pass+,Finesse Shot+,Trickster,Dead Ball
Luis Díaz|Bayern Munich|Colombia|LW|Wp|88|28|R|4|4|Rapid,Trickster,Relentless
Serge Gnabry|Bayern Munich|Germany|RW|Wp|83|30|R|4|4|Power Shot
Dayot Upamecano|Bayern Munich|France|CB|CBs|86|27|R|3|2|Bruiser,Quick Step
Kim Min-jae|Bayern Munich|South Korea|CB|CBs|83|29|R|3|2|Anticipate,Bruiser
Jonathan Tah|Bayern Munich|Germany|CB|CBs|86|29|R|3|2|Block,Aerial
Manuel Neuer|Bayern Munich|Germany|GK|GKs|81|39|R|4|1|Footwork+,Long Ball Pass
Alphonso Davies|Bayern Munich|Canada|LB|FBa|82|25|L|3|4|Rapid+
Konrad Laimer|Bayern Munich|Austria|RB/CM|CMb|85|28|R|3|3|Relentless+
Leon Goretzka|Aston Villa|Germany|CM|CMb|81|30|R|3|3|Bruiser
Nicolas Jackson|Aston Villa|Senegal|ST|STs|79|24|R|3|3|Rapid
Patrik Schick|Bayer Leverkusen|Czechia|ST|STp|83|29|L|3|3|Acrobatic,Power Shot
Alejandro Grimaldo|Atlético Madrid|Spain|LWB|FBa|85|30|L|3|4|Dead Ball+,Whipped Pass
Edmond Tapsoba|Bayer Leverkusen|Burkina Faso|CB|CBb|82|26|R|3|2|Long Ball Pass
Serhou Guirassy|Borussia Dortmund|Guinea|ST|STt|85|29|R|3|3|Power Shot+,Aerial
Gregor Kobel|Borussia Dortmund|Switzerland|GK|GK|87|27|R|3|1|Far Reach
Nico Schlotterbeck|Borussia Dortmund|Germany|CB|CBb|86|26|L|3|2|Long Ball Pass
Julian Brandt|Ajax|Germany|CAM|AM|82|29|R|4|4|Incisive Pass
Karim Adeyemi|Barcelona|Germany|LW|Wp|82|23|L|3|4|Rapid+
Xaver Schlager|Nottingham Forest|Austria|CM|CMb|78|28|R|3|3|Relentless
Hugo Larsson|Fulham|Sweden|CM|CMb|77|21|R|3|3|Press Proven
Ousmane Dembélé|Paris Saint-Germain|France|RW/ST|Wi|92|28|L|5|5|Rapid+,Finesse Shot,Trickster,Incisive Pass
Khvicha Kvaratskhelia|Paris Saint-Germain|Georgia|LW|Wi|90|24|R|4|5|Trickster+,Finesse Shot,Technical
Désiré Doué|Paris Saint-Germain|France|RW/CAM|Wi|87|20|R|4|5|Trickster,Technical
Vitinha|Paris Saint-Germain|Portugal|CM|CMp|90|25|R|4|4|Tiki Taka+,Press Proven,Incisive Pass
João Neves|Paris Saint-Germain|Portugal|CM|CMb|88|21|R|3|4|Relentless+,Press Proven
Achraf Hakimi|Paris Saint-Germain|Morocco|RB|FBa|89|27|R|3|4|Rapid+,Whipped Pass
Nuno Mendes|Paris Saint-Germain|Portugal|LB|FBa|89|23|L|3|4|Rapid+,Jockey
Marquinhos|Paris Saint-Germain|Brazil|CB|CBb|87|31|R|3|2|Anticipate,Aerial
Willian Pacho|Paris Saint-Germain|Ecuador|CB|CBs|87|24|L|3|2|Bruiser,Jockey
Lucas Chevalier|Paris Saint-Germain|France|GK|GK|80|24|R|3|1|Far Reach
Bradley Barcola|Liverpool|France|LW|Wp|85|23|R|4|4|Rapid
Gonçalo Ramos|AC Milan|Portugal|ST|STp|80|24|R|3|3|Acrobatic
Warren Zaïre-Emery|Paris Saint-Germain|France|CM|CMb|83|19|R|3|3|Press Proven
Fabián Ruiz|Paris Saint-Germain|Spain|CM|CMp|86|29|L|3|4|Long Ball Pass,Tiki Taka
Mason Greenwood|Fenerbahçe|England|RW|Wi|83|24|L|5|4|Power Shot+,Finesse Shot
Pierre-Emerick Aubameyang|Deportivo La Coruña|Gabon|ST|STs|79|36|R|4|3|Rapid
Gerónimo Rulli|Manchester City|Argentina|GK|GK|80|33|R|3|1|Far Reach
Benjamin Pavard|Inter|France|CB/RB|CBs|80|29|R|3|2|Block
Maghnes Akliouche|Paris Saint-Germain|France|RW/CAM|AM|81|23|L|3|4|Technical
Paul Pogba|Monaco|France|CM|CMp|76|32|R|4|4|Long Ball Pass,Power Shot
Olivier Giroud|Lille|France|ST|STt|77|39|L|4|3|Acrobatic,Aerial
Hákon Haraldsson|Lille|Iceland|CAM|AM|78|22|R|3|3|Technical
Vangelis Pavlidis|Benfica|Greece|ST|STc|82|27|R|3|3|Finesse Shot
Nicolás Otamendi|River Plate|Argentina|CB|CBs|78|37|R|3|2|Bruiser
Anatoliy Trubin|Benfica|Ukraine|GK|GK|80|24|R|3|1|Far Reach
Morten Hjulmand|Atlético Madrid|Denmark|CDM|DMd|83|26|R|3|3|Intercept
Francisco Trincão|Al Ahli|Portugal|RW|Wi|83|25|L|3|4|Finesse Shot
Diogo Costa|Porto|Portugal|GK|GK|86|26|R|3|1|Far Reach,Footwork
Samu Aghehowa|Porto|Spain|ST|STt|80|21|R|3|3|Aerial,Bruiser
Cristiano Ronaldo|Al Nassr|Portugal|ST|STp|84|40|R|4|5|Power Shot+,Aerial+,Dead Ball
Sadio Mané|Al Nassr|Senegal|LW|Wp|82|33|R|4|4|Rapid
João Félix|Al Nassr|Portugal|CF/LW|AM|83|26|R|4|4|Technical
Kingsley Coman|Al Nassr|France|LW|Wp|83|29|R|3|4|Rapid
Marcelo Brozović|Al Sadd|Croatia|CDM|DMp|80|33|R|3|3|Press Proven
Rúben Neves|Al Hilal|Portugal|CDM|DMp|83|28|R|4|3|Long Ball Pass+,Dead Ball
Sergej Milinković-Savić|Al Hilal|Serbia|CM|CMb|84|31|R|3|3|Aerial,Power Shot
Theo Hernández|Al Hilal|France|LB|FBa|83|28|L|3|4|Rapid+,Power Shot
Kalidou Koulibaly|Al Hilal|Senegal|CB|CBs|82|34|R|3|2|Bruiser
Yassine Bounou|Al Hilal|Morocco|GK|GK|82|34|L|3|1|Far Reach
Malcom|Al Jazira|Brazil|RW|Wi|80|28|L|3|4|Finesse Shot
Darwin Núñez|Al Diriyah|Uruguay|ST|STs|77|26|R|3|3|Rapid,Power Shot
João Cancelo|Barcelona|Portugal|RB/LB|FBp|83|31|R|4|4|Trickster,Incisive Pass
Karim Benzema|Al Hilal|France|ST|STc|82|38|R|4|4|First Touch+,Incisive Pass,Finesse Shot
N'Golo Kanté|Fenerbahçe|France|CDM|DMd|83|34|R|3|3|Intercept+,Relentless+
Riyad Mahrez|Al Shamal|Algeria|RW|Wi|80|34|L|4|4|Finesse Shot,Trickster
Ivan Toney|Al Ahli|England|ST|STc|83|29|R|4|3|Dead Ball+,Power Shot
Franck Kessié|Atalanta|Ivory Coast|CM|CMb|79|29|R|3|3|Bruiser
Édouard Mendy|Al Ahli|Senegal|GK|GK|81|33|R|3|1|Cross Claimer
Lionel Messi|Inter Miami|Argentina|CF/RW|AM|89|38|L|4|4|Finesse Shot+,Dead Ball+,Incisive Pass+,Technical,Tiki Taka
Luis Suárez|Inter Miami|Uruguay|ST|STp|78|38|R|4|3|Finesse Shot
Rodrigo De Paul|Inter Miami|Argentina|CM|CMb|83|31|R|3|4|Relentless
Jordi Alba|Inter Miami|Spain|LB|FBa|77|36|L|3|3|Whipped Pass
Son Heung-min|LAFC|South Korea|LW/ST|Wi|81|33|R|5|4|Finesse Shot+,Rapid
Denis Bouanga|LAFC|Gabon|LW|Wp|79|31|R|3|4|Rapid
Victor Osimhen|Galatasaray|Nigeria|ST|STs|85|27|R|3|3|Acrobatic+,Aerial,Rapid
Leroy Sané|Galatasaray|Germany|RW|Wp|80|29|L|3|4|Rapid,Finesse Shot
İlkay Gündoğan|Galatasaray|Germany|CM|CMp|78|35|R|4|3|Tiki Taka
Mauro Icardi|Galatasaray|Argentina|ST|STp|78|32|R|3|3|Acrobatic
Lucas Torreira|Galatasaray|Uruguay|CDM|DMd|81|29|R|3|3|Intercept
Ederson|Fenerbahçe|Brazil|GK|GKs|82|32|L|3|1|Long Ball Pass+,Footwork
Marco Asensio|Fenerbahçe|Spain|RW/CAM|Wi|82|29|L|3|4|Finesse Shot
Youssef En-Nesyri|Al Ittihad|Morocco|ST|STt|80|28|L|3|3|Aerial
Milan Škriniar|Fenerbahçe|Slovakia|CB|CBs|81|30|R|3|2|Block
Yves Bissouma|Ajax|Mali|CDM|DMd|77|29|R|3|3|Press Proven
Richarlison|Tottenham Hotspur|Brazil|ST|STc|78|28|R|4|4|Acrobatic
Rodrigo Bentancur|Tottenham Hotspur|Uruguay|CM|CMp|79|28|R|3|3|Press Proven
Djed Spence|Inter|England|RB/LB|FBa|80|25|R|3|3|Rapid
Dan Burn|Newcastle United|England|CB/LB|CBs|79|33|L|3|2|Aerial
Harvey Barnes|Newcastle United|England|LW|Wi|80|28|R|3|3|Finesse Shot
Anthony Elanga|Newcastle United|Sweden|RW|Wp|79|23|R|3|3|Rapid+
Lucas Digne|Paris Saint-Germain|France|LB|FBa|80|32|L|3|3|Whipped Pass
Matty Cash|Aston Villa|Poland|RB|FBd|81|28|R|3|3|Relentless
Jadon Sancho|Aston Villa|England|LW|Wi|77|25|R|4|5|Trickster
Harvey Elliott|Valencia|England|CAM/RW|AM|77|22|L|3|4|Technical
Yankuba Minteh|Brighton|Gambia|RW|Wp|80|21|L|3|4|Rapid
Jan Paul van Hecke|Tottenham Hotspur|Netherlands|CB|CBb|81|25|R|3|2|Long Ball Pass
Bart Verbruggen|Brighton|Netherlands|GK|GKs|81|23|R|3|1|Footwork
Callum Hudson-Odoi|Nottingham Forest|England|LW|Wp|78|25|R|4|4|Trickster
Nikola Milenković|Nottingham Forest|Serbia|CB|CBs|80|28|R|3|2|Aerial
Matz Sels|Nottingham Forest|Belgium|GK|GK|81|33|R|3|1|Far Reach
Dean Henderson|Crystal Palace|England|GK|GK|82|28|R|3|1|Far Reach
Ismaïla Sarr|Crystal Palace|Senegal|RW|Wp|81|27|R|3|3|Rapid
Crysencio Summerville|Al Hilal|Netherlands|LW|Wp|78|24|R|3|4|Trickster
Tomáš Souček|West Ham United|Czechia|CM|CMb|76|30|R|3|2|Aerial
Alphonse Areola|West Ham United|France|GK|GK|75|32|R|3|1|Far Reach
Illia Zabarnyi|Paris Saint-Germain|Ukraine|CB|CBs|80|23|R|3|2|Anticipate
Justin Kluivert|Bournemouth|Netherlands|CAM/LW|AM|79|26|R|4|4|Technical
Marcos Senesi|Tottenham Hotspur|Argentina|CB|CBb|82|28|L|3|2|Long Ball Pass
Evanilson|Bournemouth|Brazil|ST|STc|79|26|R|3|3|Acrobatic
James Tarkowski|Everton|England|CB|CBs|80|33|R|3|2|Aerial,Block
Idrissa Gueye|Al Diriyah|Senegal|CDM|DMd|79|36|R|3|2|Intercept
Emile Smith Rowe|Fulham|England|CAM|AM|77|25|R|4|4|Technical
Raúl Jiménez|Wolves|Mexico|ST|STt|78|34|R|3|3|Aerial
Bernd Leno|Fulham|Germany|GK|GK|79|33|R|3|1|Far Reach
Mikkel Damsgaard|Brentford|Denmark|CAM|AM|80|25|R|3|4|Incisive Pass
Kevin Schade|Brentford|Germany|LW|Wp|79|24|R|3|3|Rapid
Nathan Collins|Brentford|Ireland|CB|CBs|79|24|R|3|2|Aerial
Jørgen Strand Larsen|Crystal Palace|Norway|ST|STt|77|25|R|3|3|Aerial
Ángel Correa|River Plate|Argentina|CF|STc|78|30|R|4|4|Technical
Gerard Moreno|Villarreal|Spain|ST|STc|81|33|L|4|3|Finesse Shot
Yeremy Pino|Crystal Palace|Spain|RW|Wi|79|23|L|3|4|Technical
Pape Gueye|Villarreal|Senegal|CM|CMb|80|26|L|3|3|Relentless
Luiz Júnior|Villarreal|Brazil|GK|GK|78|24|R|3|1|Far Reach
Ayoze Pérez|Villarreal|Spain|ST/LW|STc|80|32|R|4|4|Finesse Shot
Brais Méndez|Columbus Crew|Spain|CAM|AM|78|28|L|3|4|Dead Ball
Álex Remiro|Real Sociedad|Spain|GK|GK|81|30|R|3|1|Far Reach
Igor Zubeldia|Real Sociedad|Spain|CB|CBs|77|28|R|3|2|Anticipate
Giovani Lo Celso|Real Betis|Argentina|CM/CAM|CMp|80|29|L|4|4|Incisive Pass
Cucho Hernández|Real Betis|Colombia|ST|STc|79|26|R|3|3|Power Shot
Isaac Romero|Sevilla|Spain|ST|STt|74|25|R|3|3|Bruiser
Dodi Lukébakio|Benfica|Belgium|RW|Wi|80|28|L|3|4|Power Shot
Dan Ndoye|Nottingham Forest|Switzerland|RW|Wp|77|25|R|3|4|Rapid
Matías Soulé|Roma|Argentina|RW|Wi|80|22|L|3|4|Trickster
Artem Dovbyk|Bologna|Ukraine|ST|STt|79|28|L|3|3|Aerial,Power Shot
Lorenzo Pellegrini|Roma|Italy|CAM|AM|78|29|R|4|3|Dead Ball
Gianluca Mancini|Roma|Italy|CB|CBs|82|29|R|3|2|Aerial
Valentín Castellanos|West Ham United|Argentina|ST|STc|77|27|R|3|3|Acrobatic
Mattéo Guendouzi|Fenerbahçe|France|CM|CMb|81|26|R|3|3|Relentless
Ivan Provedel|Inter|Italy|GK|GK|83|31|R|3|1|Far Reach
Mario Pašalić|Atalanta|Croatia|CM|CMb|79|30|R|3|3|Aerial
Gianluca Scamacca|Atalanta|Italy|ST|STt|78|27|R|3|3|Power Shot,Acrobatic
Éderson|Atalanta|Brazil|CM|CMb|82|26|R|3|3|Relentless
Isak Hien|Atalanta|Sweden|CB|CBs|79|26|R|3|2|Bruiser
Nico Paz|Como|Argentina|CAM|AM|84|21|L|4|4|Finesse Shot+,Dead Ball,Technical
Matteo Politano|Napoli|Italy|RW|Wi|80|32|L|3|4|Relentless
Noa Lang|Napoli|Netherlands|LW|Wi|79|26|R|3|5|Trickster
Alex Meret|Napoli|Italy|GK|GK|81|28|L|3|1|Far Reach
Ritsu Dōan|Eintracht Frankfurt|Japan|RW|Wi|80|27|L|3|4|Technical
Kevin Trapp|Paris FC|Germany|GK|GK|78|35|R|3|1|Far Reach
Deniz Undav|VfB Stuttgart|Germany|ST|STc|85|29|R|4|3|Finesse Shot
Angelo Stiller|VfB Stuttgart|Germany|CDM|DMp|83|24|L|3|3|Long Ball Pass
Alexander Nübel|Beşiktaş|Germany|GK|GK|80|29|R|3|1|Far Reach
Maximilian Mittelstädt|VfB Stuttgart|Germany|LB|FBa|83|28|L|3|3|Whipped Pass
David Raum|RB Leipzig|Germany|LB|FBa|83|27|L|3|3|Whipped Pass+
Péter Gulácsi|Villarreal|Hungary|GK|GK|82|35|R|3|1|Footwork
Christoph Baumgartner|RB Leipzig|Austria|CAM|AM|83|26|L|3|3|Relentless
Exequiel Palacios|Ipswich Town|Argentina|CM|CMp|83|27|R|3|4|Press Proven
Mark Flekken|Bayer Leverkusen|Netherlands|GK|GKs|77|32|R|3|1|Footwork
Emre Can|Borussia Dortmund|Germany|CDM/CB|DMd|81|31|R|3|3|Bruiser
Felix Nmecha|Borussia Dortmund|Germany|CM|CMb|83|25|R|3|4|Press Proven
Waldemar Anton|Borussia Dortmund|Germany|CB|CBs|84|29|R|3|2|Block
Jonathan Burkardt|Eintracht Frankfurt|Germany|ST|STp|82|25|R|3|3|Finesse Shot
Robin Koch|Eintracht Frankfurt|Germany|CB|CBs|79|29|R|3|2|Aerial
Aleksandr Golovin|Monaco|Russia|CAM|AM|78|29|R|4|4|Technical
Folarin Balogun|Monaco|USA|ST|STs|80|24|R|3|3|Rapid
Thilo Kehrer|Ajax|Germany|CB/RB|CBs|77|29|R|3|2|Jockey
Leonardo Balerdi|Roma|Argentina|CB|CBs|79|26|R|3|2|Aerial
Pierre-Emile Højbjerg|Marseille|Denmark|CDM|DMp|80|30|R|3|3|Long Ball Pass
Amine Gouiri|Marseille|Algeria|ST/LW|STc|80|25|R|3|4|Technical
Hamza Igamane|Lille|Morocco|ST|STs|76|23|R|3|3|Rapid
Berke Özer|Lille|Turkey|GK|GK|79|25|R|3|1|Far Reach
Orkun Kökçü|Beşiktaş|Turkey|CM|CMp|82|25|R|3|4|Long Ball Pass
Fredrik Aursnes|Benfica|Norway|CM|CMb|81|30|R|4|3|Press Proven
António Silva|Bournemouth|Portugal|CB|CBb|77|22|R|3|2|Long Ball Pass
Luis Suárez Charris|Sporting CP|Colombia|ST|STp|78|28|R|3|3|Power Shot
Gonçalo Inácio|Sporting CP|Portugal|CB|CBb|80|24|L|3|2|Long Ball Pass
Pedro Gonçalves|Fiorentina|Portugal|CAM|AM|82|27|R|4|4|Finesse Shot
Alan Varela|Porto|Argentina|CDM|DMd|80|24|R|3|3|Intercept
Jhon Durán|Benfica|Colombia|ST|STt|78|22|L|3|3|Power Shot
Talisca|Al Jazira|Brazil|CAM|AM|81|31|L|3|3|Power Shot+
Barış Alper Yılmaz|Galatasaray|Turkey|RW|Wp|80|25|R|3|3|Rapid,Bruiser
Uğurcan Çakır|Galatasaray|Turkey|GK|GK|80|29|R|3|1|Far Reach
Steven Bergwijn|Al Ittihad|Netherlands|LW|Wp|78|28|R|3|4|Rapid
Fabinho|Trabzonspor|Brazil|CDM|DMd|82|32|R|3|3|Intercept
Houssem Aouar|Al Ittihad|Algeria|CM|CMp|78|27|R|4|4|Technical
Merih Demiral|Al Ahli|Turkey|CB|CBs|80|27|R|3|2|Bruiser
Galeno|Al Ahli|Brazil|LW|Wp|81|28|L|3|4|Rapid
Aleksandar Mitrović|Al Rayyan|Serbia|ST|STt|78|31|R|3|3|Aerial+
Moussa Diaby|Bayer Leverkusen|France|RW|Wp|82|26|L|3|4|Rapid+
Sergio Busquets|Inter Miami|Spain|CDM|DMp|76|37|R|3|3|Tiki Taka+
Hugo Lloris|LAFC|France|GK|GK|75|39|L|3|1|Far Reach
Marco Reus|LA Galaxy|Germany|CAM|AM|78|36|R|4|4|Dead Ball
Riqui Puig|LA Galaxy|Spain|CM|CMp|74|26|R|3|4|Tiki Taka
Thiago Almada|River Plate|Argentina|CAM|AM|78|24|R|4|4|Dead Ball,Technical
Johnny Cardoso|Atlético Madrid|USA|CDM|DMd|80|24|R|3|3|Intercept
Giuliano Simeone|Atlético Madrid|Argentina|RW|Wp|82|23|R|3|3|Relentless
Dávid Hancko|Atlético Madrid|Slovakia|CB/LB|CBb|83|28|L|3|2|Long Ball Pass
Raúl Asencio|Real Madrid|Spain|CB|CBs|78|22|R|3|2|Aerial
Dani Carvajal|Getafe|Spain|RB|FBd|82|33|R|3|3|Jockey,Relentless
Ferland Mendy|Real Madrid|France|LB|FBd|80|30|L|3|3|Jockey
Andriy Lunin|Real Madrid|Ukraine|GK|GK|80|26|R|3|1|Far Reach
Marc-André ter Stegen|Ajax|Germany|GK|GKs|82|33|R|4|1|Footwork,Long Ball Pass
Eric García|Barcelona|Spain|CB/CDM|CBb|82|24|R|3|2|Long Ball Pass
Marc Casadó|Deportivo La Coruña|Spain|CDM|DMd|78|22|R|3|3|Intercept
Roony Bardghji|Barcelona|Sweden|RW|Wi|74|20|L|3|4|Trickster
Dani Vivian|Athletic Club|Spain|CB|CBs|82|26|R|3|2|Anticipate
Aymeric Laporte|Athletic Club|Spain|CB|CBb|84|31|L|3|2|Long Ball Pass
Gorka Guruzeta|Athletic Club|Spain|ST|STt|78|29|R|3|2|Aerial
Pepelu|Valencia|Spain|CDM|DMp|76|27|R|3|3|Dead Ball
Giorgi Mamardashvili|Liverpool|Georgia|GK|GK|83|25|R|3|1|Far Reach
Conor Bradley|Liverpool|Northern Ireland|RB|FBa|76|22|R|3|3|Relentless
Wataru Endō|Liverpool|Japan|CDM|DMd|78|32|R|3|2|Intercept
Ethan Nwaneri|Borussia Dortmund|England|CAM/RW|AM|75|18|L|3|4|Technical
Myles Lewis-Skelly|Arsenal|England|LB/CM|FBd|78|19|R|3|3|Press Proven
Christian Nørgaard|Everton|Denmark|CDM|DMd|79|32|R|3|2|Intercept
Kepa Arrizabalaga|Arsenal|Spain|GK|GK|78|31|R|3|1|Far Reach
Malo Gusto|Chelsea|France|RB|FBa|79|22|R|3|3|Rapid
Trevoh Chalobah|Como|England|CB|CBs|80|26|R|3|2|Aerial
Roméo Lavia|Chelsea|Belgium|CDM|DMp|78|22|R|3|3|Press Proven
Jamie Gittens|Chelsea|England|LW|Wp|77|21|R|3|4|Rapid,Trickster
Senne Lammens|Manchester United|Belgium|GK|GK|82|23|R|3|1|Far Reach
Luke Shaw|Manchester United|England|LB|FBd|79|30|L|3|3|Long Ball Pass
Harry Maguire|Manchester United|England|CB|CBs|82|32|R|3|2|Aerial
Patrick Dorgu|Manchester United|Denmark|LWB|FBa|78|21|L|3|3|Rapid
James Trafford|Leeds United|England|GK|GK|79|23|L|3|1|Footwork
Nathan Aké|Fenerbahçe|Netherlands|CB/LB|CBb|80|30|L|3|2|Jockey
Jack Hinshelwood|Brighton|England|CM|CMb|77|20|R|3|3|Relentless
Georginio Rutter|Brighton|France|CAM/ST|AM|77|23|R|3|4|Trickster
Callum Wilson|Brentford|England|ST|STp|76|33|R|3|3|Finesse Shot
Edson Álvarez|West Ham United|Mexico|CDM|DMd|77|28|R|3|2|Intercept
Lucas Hernández|Paris Saint-Germain|France|LB/CB|CBs|81|29|L|3|2|Bruiser
Lee Kang-in|Atlético Madrid|South Korea|CAM/RW|AM|80|24|L|3|4|Dead Ball,Incisive Pass
Senny Mayulu|Paris Saint-Germain|France|CM|CMb|79|19|R|3|3|Press Proven
Ibrahim Mbaye|Aston Villa|Senegal|RW|Wp|76|17|L|3|4|Rapid
Kenneth Taylor|Lazio|Netherlands|CM|CMb|79|23|L|3|3|Relentless
Ivan Perišić|PSV|Croatia|LW/LWB|Wi|81|36|R|5|3|Whipped Pass
Ismael Saibari|Bayern Munich|Morocco|CAM|AM|83|24|R|3|4|Technical
Quinten Timber|Crystal Palace|Netherlands|CM|CMb|79|24|R|3|3|Press Proven
Ayase Ueda|Lille|Japan|ST|STp|78|27|R|3|3|Finesse Shot
Kasper Schmeichel|Celtic|Denmark|GK|GK|74|39|R|3|1|Far Reach
Callum McGregor|Celtic|Scotland|CM|CMp|77|32|L|3|3|Tiki Taka
Brenden Aaronson|Leeds United|USA|CAM|AM|76|25|R|3|4|Relentless
Ethan Ampadu|Leeds United|Wales|CDM|DMd|80|25|R|3|2|Intercept
Lukas Nmecha|Leeds United|Germany|ST|STc|76|27|R|3|3|Power Shot
Wilson Isidor|Sunderland|Haiti|ST|STs|72|25|R|3|3|Rapid
Granit Xhaka|Sunderland|Switzerland|CM|DMp|83|33|L|3|3|Long Ball Pass+,Dead Ball
Enzo Le Fée|Sunderland|France|CM|CMp|80|25|R|3|4|Technical
Robin Roefs|Sunderland|Netherlands|GK|GK|81|22|L|3|1|Far Reach
Lyle Foster|Houston Dynamo|South Africa|ST|STc|72|25|R|3|3|Power Shot
Martin Dúbravka|Tottenham Hotspur|Slovakia|GK|GK|77|36|R|3|1|Far Reach
Josh Cullen|Burnley|Ireland|CM|DMp|77|29|R|3|2|Press Proven
Jordan Henderson|Chelsea|England|CM|CMp|78|35|R|3|3|Long Ball Pass
Yoane Wissa|Newcastle United|DR Congo|ST|STs|80|29|R|4|4|Acrobatic,Rapid
Matheus França|Alverca|Brazil|CAM|AM|68|21|R|3|4|Trickster
Tyler Adams|Bournemouth|USA|CDM|DMd|79|26|R|3|3|Intercept
Mats Wieffer|Brighton|Netherlands|CDM|DMp|79|26|R|3|3|Long Ball Pass
Jarrad Branthwaite|Everton|England|CB|CBb|79|23|L|3|2|Long Ball Pass
Dwight McNeil|Crystal Palace|England|LW|Wi|76|26|L|3|3|Whipped Pass
Beto|Fiorentina|Guinea-Bissau|ST|STt|77|27|R|3|2|Aerial
Kiernan Dewsbury-Hall|Everton|England|CM|CMb|81|27|L|3|3|Relentless
Lewis Hall|Newcastle United|England|LB|FBa|83|21|L|3|3|Whipped Pass
Tino Livramento|Newcastle United|England|RB|FBa|81|23|R|3|3|Rapid
Andrey Santos|Manchester United|Brazil|CM|CMb|80|21|R|3|3|Press Proven
Jobe Bellingham|Borussia Dortmund|England|CM|CMb|77|20|R|3|3|Relentless
Yan Couto|Como|Brazil|RB|FBa|77|23|R|3|4|Trickster
Fábio Silva|Borussia Dortmund|Portugal|ST|STc|78|23|R|3|3|Finesse Shot
Assan Ouédraogo|RB Leipzig|Germany|CM|CMb|76|19|R|3|3|Power Shot
Lennart Karl|Bayern Munich|Germany|RW|Wi|77|17|L|3|4|Technical
Tom Bischof|Bayern Munich|Germany|CM|CMp|79|20|L|3|3|Long Ball Pass
Kennet Eichhorn|Bayer Leverkusen|Germany|CDM|DMd|64|16|R|3|2|Intercept
Endrick|Real Madrid|Brazil|ST|STs|79|19|L|3|4|Power Shot
Mikey Moore|1. FC Köln|England|LW|Wp|74|18|R|3|4|Trickster
Chido Obi|Willem II|Denmark|ST|STt|63|18|R|3|3|Power Shot
Rico Lewis|Manchester City|England|RB/CM|FBd|77|21|R|3|3|Press Proven
Oscar Bobb|Fulham|Norway|RW|Wi|76|22|L|3|4|Trickster
Divine Mukasa|West Ham United|England|CAM|AM|62|18|R|3|4|Technical
Rio Ngumoha|Liverpool|England|LW|Wp|75|17|R|3|4|Rapid
Max Dowman|Arsenal|England|RW|Wi|64|16|L|3|4|Trickster
Jorrel Hato|Chelsea|Netherlands|LB/CB|CBb|78|19|L|3|2|Long Ball Pass
Archie Gray|Tottenham Hotspur|England|CM/RB|CMb|77|19|R|3|3|Relentless
Lucas Bergvall|Tottenham Hotspur|Sweden|CM|CMb|78|19|L|3|4|Press Proven
Mathys Tel|Tottenham Hotspur|France|ST/LW|STs|78|20|R|3|4|Rapid
Kevin Danso|Sunderland|Austria|CB|CBs|79|27|R|3|2|Bruiser
Brahim Díaz|Real Madrid|Morocco|CAM/RW|AM|81|27|R|4|4|Technical,Quick Step
Cristhian Mosquera|Arsenal|Spain|CB|CBs|78|22|R|3|2|Block
Nico O'Reilly|Manchester City|England|LB/CM|FBa|83|21|L|3|3|Relentless
Aleksandar Pavlović|Bayern Munich|Germany|CDM/CM|DMp|83|22|R|4|3|Tiki Taka+
Can Uzun|Eintracht Frankfurt|Turkey|CAM|AM|78|20|L|4|4|Technical
Thomas Müller|Vancouver Whitecaps|Germany|CAM/CF|AM|80|37|R|4|3|Incisive Pass
Neymar|Santos|Brazil|LW/CAM|AM|82|34|R|5|5|Trickster+,Finesse Shot,Technical
Sunil Chhetri|Bengaluru|India|ST/LW|STp|85|42|R|4|4|Finesse Shot+,Aerial,First Touch
`;

/* Icons: retired legends at their peak. Club is "Icons" so they link to everyone. */
export const ICONS = `
Pelé|Icons|Brazil|CF/CAM|STc|94|29|R|4|5|Finesse Shot+,Power Shot,Acrobatic,First Touch+
Diego Maradona|Icons|Argentina|CAM|AM|94|26|L|3|5|Technical+,Trickster+,Incisive Pass,Dead Ball
Johan Cruyff|Icons|Netherlands|CF|STc|93|27|R|4|5|Technical+,Incisive Pass,Trickster
Zinedine Zidane|Icons|France|CAM|CMp|94|30|R|4|5|Technical+,First Touch+,Incisive Pass
Ronaldo Nazário|Icons|Brazil|ST|STs|94|22|R|4|5|Rapid+,Finesse Shot+,Trickster
Ronaldinho|Icons|Brazil|LW/CAM|Wi|92|26|R|4|5|Trickster+,Dead Ball+,Incisive Pass
Thierry Henry|Icons|France|ST/LW|STs|92|27|R|4|4|Finesse Shot+,Rapid+
Paolo Maldini|Icons|Italy|CB/LB|CBb|92|28|R|4|2|Anticipate+,Jockey+,Block
Franz Beckenbauer|Icons|Germany|CB|CBb|92|29|R|4|3|Long Ball Pass+,Anticipate
Kaká|Icons|Brazil|CAM|AM|90|25|R|4|4|Rapid,Incisive Pass,Finesse Shot
Andrea Pirlo|Icons|Italy|CM|CMp|90|30|R|4|4|Long Ball Pass+,Dead Ball+,Incisive Pass
Xavi|Icons|Spain|CM|CMp|93|30|R|4|4|Tiki Taka+,Incisive Pass+
Andrés Iniesta|Icons|Spain|CM|CMp|93|28|R|4|5|Technical+,Tiki Taka
Lev Yashin|Icons|Russia|GK|GK|92|30|R|3|1|Far Reach+,Footwork+,Cross Claimer
Gianluigi Buffon|Icons|Italy|GK|GK|92|28|R|3|1|Far Reach+,Footwork
Zlatan Ibrahimović|Icons|Sweden|ST|STt|90|31|R|4|4|Acrobatic+,Power Shot,Technical
Wayne Rooney|Icons|England|ST/CAM|STc|91|26|R|4|4|Power Shot+,Relentless
Steven Gerrard|Icons|England|CM|CMb|90|27|R|4|3|Power Shot+,Long Ball Pass,Relentless
Frank Lampard|Icons|England|CM|CMb|89|29|R|4|3|Power Shot,Finesse Shot
Didier Drogba|Icons|Ivory Coast|ST|STt|90|30|R|4|3|Power Shot+,Aerial+,Bruiser
Roberto Carlos|Icons|Brazil|LB|FBa|91|29|L|3|4|Power Shot+,Rapid,Dead Ball+
Cafu|Icons|Brazil|RB|FBa|91|28|R|3|3|Relentless+,Rapid
Fabio Cannavaro|Icons|Italy|CB|CBs|91|33|R|3|2|Anticipate+,Block+
Marco van Basten|Icons|Netherlands|ST|STc|92|26|R|4|4|Acrobatic+,Finesse Shot
Eusébio|Icons|Portugal|ST|STs|92|24|R|4|4|Power Shot+,Rapid
Gerd Müller|Icons|Germany|ST|STp|92|27|R|4|3|Acrobatic+,First Touch+
Patrick Vieira|Icons|France|CDM|DMd|90|27|R|3|3|Bruiser+,Intercept,Relentless
Claude Makélélé|Icons|France|CDM|DMd|88|30|R|3|3|Intercept+,Press Proven
Ruud Gullit|Icons|Netherlands|CF/CAM|STc|91|26|R|4|4|Power Shot,Aerial,Relentless
Peter Schmeichel|Icons|Denmark|GK|GK|90|32|R|3|1|Far Reach+,Cross Claimer
Ferenc Puskás|Icons|Hungary|ST/CF|STp|92|28|L|4|4|Power Shot+,Finesse Shot,First Touch
Alfredo Di Stéfano|Icons|Argentina|CF/CAM|STc|92|30|R|4|4|Relentless+,Incisive Pass,Finesse Shot
George Best|Icons|Northern Ireland|RW/CF|Wi|92|22|R|4|5|Trickster+,Rapid,Technical
Bobby Charlton|Icons|England|CAM/CM|AM|90|28|R|5|3|Power Shot+,Long Ball Pass
Roberto Baggio|Icons|Italy|CF/CAM|STc|91|27|R|4|5|Dead Ball+,Finesse Shot+,Technical
Francesco Totti|Icons|Italy|CF/CAM|STc|92|30|R|4|4|Incisive Pass+,Power Shot,Dead Ball
Alessandro Del Piero|Icons|Italy|CF/LW|STc|90|27|R|4|4|Finesse Shot+,Dead Ball+
Raúl|Icons|Spain|ST/CF|STs|90|27|L|4|3|Finesse Shot+,First Touch
Luís Figo|Icons|Portugal|RW/RM|Wi|91|28|R|4|5|Incisive Pass+,Trickster,Whipped Pass
Rivaldo|Icons|Brazil|LW/CAM|Wi|91|27|L|3|5|Acrobatic+,Power Shot+,Trickster
Romário|Icons|Brazil|ST|STs|92|28|R|4|4|Finesse Shot+,Quick Step+
Andriy Shevchenko|Icons|Ukraine|ST|STs|91|27|R|4|4|Finesse Shot+,Rapid
Carles Puyol|Icons|Spain|CB|CBs|90|29|R|3|2|Block+,Bruiser,Aerial
Iker Casillas|Icons|Spain|GK|GK|91|27|L|3|1|Footwork+,Far Reach
Alessandro Nesta|Icons|Italy|CB|CBb|91|28|R|3|2|Anticipate+,Jockey+
Lothar Matthäus|Icons|Germany|CM/CDM|CMb|92|29|R|4|3|Relentless+,Power Shot,Intercept
Dennis Bergkamp|Icons|Netherlands|CF/CAM|STc|91|29|R|5|4|First Touch+,Technical+,Incisive Pass
Samuel Eto'o|Icons|Cameroon|ST|STs|91|27|R|4|4|Rapid+,Finesse Shot
George Weah|Icons|Liberia|ST|STs|91|28|R|4|4|Rapid+,Power Shot
Hristo Stoichkov|Icons|Bulgaria|LW/ST|Wi|90|28|L|3|4|Power Shot+,Dead Ball
Michel Platini|Icons|France|CAM|AM|92|29|R|4|4|Dead Ball+,Incisive Pass+,Finesse Shot
David Beckham|Icons|England|RM/CM|Wp|90|27|R|4|4|Whipped Pass+,Dead Ball+,Long Ball Pass,Incisive Pass
Paul Scholes|Icons|England|CM/CAM|CMp|90|29|R|4|3|Long Ball Pass+,Power Shot+,Tiki Taka,Incisive Pass
Ryan Giggs|Icons|Wales|LW/LM|Wi|89|25|L|3|4|Rapid+,Trickster,Whipped Pass
Eric Cantona|Icons|France|CF/ST|STc|90|28|R|4|4|Chip Shot+,Finesse Shot,First Touch
Roy Keane|Icons|Ireland|CDM/CM|DMd|89|28|R|3|3|Bruiser+,Relentless+,Intercept
Rio Ferdinand|Icons|England|CB|CBb|89|28|R|3|2|Anticipate+,Long Ball Pass,Jockey
John Terry|Icons|England|CB|CBs|89|28|R|3|2|Block+,Aerial+,Anticipate
Nemanja Vidić|Icons|Serbia|CB|CBs|89|28|R|3|2|Aerial+,Bruiser+,Block
Alan Shearer|Icons|England|ST|STc|90|26|R|4|3|Power Shot+,Power Header+,Finesse Shot
Michael Owen|Icons|England|ST|STs|89|22|R|4|3|Rapid+,Finesse Shot+,Quick Step
Gary Lineker|Icons|England|ST|STp|89|26|R|3|3|Finesse Shot+,Quick Step
Sol Campbell|Icons|England|CB|CBs|88|27|R|3|2|Bruiser+,Block,Aerial
Ashley Cole|Icons|England|LB|FBa|89|27|L|3|3|Jockey+,Rapid,Intercept
Robert Pires|Icons|France|LM/CAM|AM|88|28|L|4|4|Finesse Shot+,Technical,Incisive Pass
Freddie Ljungberg|Icons|Sweden|RM/CAM|Wp|86|25|R|3|3|Relentless,Rapid
Petr Čech|Icons|Czechia|GK|GK|90|25|L|3|1|Far Reach+,Footwork,Cross Claimer
Edwin van der Sar|Icons|Netherlands|GK|GKs|89|36|R|4|1|Long Ball Pass+,Footwork,Far Reach
Michael Ballack|Icons|Germany|CM/CAM|CMb|89|27|R|5|3|Power Shot+,Aerial+,Long Ball Pass
Oliver Kahn|Icons|Germany|GK|GK|93|33|R|3|1|Far Reach+,Footwork+,Cross Claimer
Miroslav Klose|Icons|Germany|ST|STp|88|28|R|4|3|Power Header+,Acrobatic,Quick Step
Bastian Schweinsteiger|Icons|Germany|CM|CMb|89|29|R|4|3|Long Ball Pass+,Relentless,Power Shot
Karl-Heinz Rummenigge|Icons|Germany|ST/RW|STs|89|26|R|4|4|Finesse Shot+,Rapid
Jürgen Klinsmann|Icons|Germany|ST|STp|88|29|R|4|3|Power Header+,Acrobatic
Ronald Koeman|Icons|Netherlands|CB|CBb|89|28|R|4|2|Dead Ball+,Long Ball Pass+,Power Shot
Frank Rijkaard|Icons|Netherlands|CDM/CB|DMd|90|28|R|4|3|Intercept+,Bruiser,Long Ball Pass
Clarence Seedorf|Icons|Netherlands|CM|CMb|89|28|R|4|4|Power Shot+,Technical,Long Ball Pass
Patrick Kluivert|Icons|Netherlands|ST|STc|88|24|R|4|4|First Touch+,Finesse Shot
Ruud van Nistelrooy|Icons|Netherlands|ST|STp|90|27|R|4|3|Finesse Shot+,Quick Step+,Power Header
Robin van Persie|Icons|Netherlands|ST|STc|89|29|L|3|4|Acrobatic+,Finesse Shot+,Power Shot
Johan Neeskens|Icons|Netherlands|CM|CMb|88|25|R|4|3|Relentless+,Power Shot
Marcel Desailly|Icons|France|CB/CDM|CBs|89|29|R|3|2|Bruiser+,Anticipate,Block
Lilian Thuram|Icons|France|RB/CB|FBd|88|26|R|3|2|Jockey+,Anticipate,Rapid
Laurent Blanc|Icons|France|CB|CBb|87|32|R|4|2|Long Ball Pass+,Anticipate
Jean-Pierre Papin|Icons|France|ST|STp|88|27|R|4|3|Acrobatic+,Finesse Shot
David Trezeguet|Icons|France|ST|STp|88|28|R|3|3|Power Header+,Quick Step
Emmanuel Petit|Icons|France|CDM/CM|DMp|86|28|L|3|3|Long Ball Pass+,Intercept
Paolo Rossi|Icons|Italy|ST|STp|88|26|R|3|3|Quick Step+,Finesse Shot
Franco Baresi|Icons|Italy|CB|CBb|92|29|R|3|2|Anticipate+,Intercept+,Jockey
Gianluca Zambrotta|Icons|Italy|RB/LB|FBa|87|27|R|5|3|Rapid,Jockey
Filippo Inzaghi|Icons|Italy|ST|STp|87|29|R|3|3|Quick Step+,Power Header
Christian Vieri|Icons|Italy|ST|STt|88|28|L|3|3|Bruiser+,Power Shot+
Gennaro Gattuso|Icons|Italy|CDM|DMd|87|28|R|3|2|Relentless+,Bruiser+,Intercept
Javier Zanetti|Icons|Argentina|RB/CDM|FBa|90|28|R|4|3|Relentless+,Jockey
Gabriel Batistuta|Icons|Argentina|ST|STc|90|29|R|3|3|Power Shot+,Finesse Shot,Power Header
Hernán Crespo|Icons|Argentina|ST|STp|87|26|R|3|3|Power Header+,Quick Step
Juan Román Riquelme|Icons|Argentina|CAM|AM|89|28|R|4|4|Incisive Pass+,Technical+,Dead Ball
Javier Mascherano|Icons|Argentina|CDM/CB|DMd|87|28|R|3|2|Intercept+,Relentless
Pavel Nedvěd|Icons|Czechia|LM/CAM|AM|90|31|R|5|4|Power Shot+,Relentless,Finesse Shot
Michael Laudrup|Icons|Denmark|CAM|AM|89|28|R|4|5|Incisive Pass+,Technical+
Gheorghe Hagi|Icons|Romania|CAM|AM|89|29|L|3|5|Finesse Shot+,Dead Ball,Technical
Davor Šuker|Icons|Croatia|ST|STp|88|30|L|3|4|Finesse Shot+,Chip Shot
Zico|Icons|Brazil|CAM|AM|92|29|R|4|5|Dead Ball+,Finesse Shot+,Incisive Pass
Sócrates|Icons|Brazil|CM/CAM|AM|89|28|R|5|4|Incisive Pass+,Technical
Garrincha|Icons|Brazil|RW|Wi|92|28|R|3|5|Trickster+,Rapid+,Technical
Bebeto|Icons|Brazil|ST|STs|87|30|R|3|4|Finesse Shot,Quick Step
Adriano|Icons|Brazil|ST|STt|88|23|L|3|4|Power Shot+,Bruiser
Juninho Pernambucano|Icons|Brazil|CAM/CM|CMp|89|31|R|4|4|Dead Ball+,Long Ball Pass+,Incisive Pass,Power Shot
Edgar Davids|Icons|Netherlands|CDM/CM|DMd|88|27|L|4|4|Intercept+,Relentless+,Bruiser+,Technical
Claudio Pizarro|Icons|Peru|ST/CF|STc|86|28|R|4|4|Aerial+,Finesse Shot+,First Touch
Roque Santa Cruz|Icons|Paraguay|ST|STt|83|26|R|4|4|Aerial+,Acrobatic,First Touch
Gary Neville|Icons|England|RB|FBd|86|27|R|3|2|Whipped Pass,Anticipate,Relentless
Lúcio|Icons|Brazil|CB|CBs|87|27|R|3|2|Bruiser+,Block
Jairzinho|Icons|Brazil|RW|Wi|89|25|R|4|4|Rapid+,Power Shot
Raí|Icons|Brazil|CAM|AM|86|28|R|4|4|Dead Ball,Incisive Pass
Iván Zamorano|Icons|Chile|ST|STp|86|28|R|3|3|Power Header+,Acrobatic
Carlos Valderrama|Icons|Colombia|CAM|AM|87|30|R|4|4|Incisive Pass+,Tiki Taka
Hugo Sánchez|Icons|Mexico|ST|STp|89|28|R|3|4|Acrobatic+,Finesse Shot
Rafael Márquez|Icons|Mexico|CB/CDM|CBb|86|28|R|4|3|Long Ball Pass+,Anticipate
Jay-Jay Okocha|Icons|Nigeria|CAM|AM|86|26|R|4|5|Trickster+,Technical
Yaya Touré|Icons|Ivory Coast|CM|CMb|89|30|R|4|4|Power Shot+,Bruiser,Long Ball Pass
Michael Essien|Icons|Ghana|CM/CDM|CMb|87|26|R|3|3|Relentless+,Power Shot
Abedi Pelé|Icons|Ghana|CAM|AM|86|28|R|4|4|Trickster,Technical
Park Ji-sung|Icons|South Korea|CM/RM|CMb|85|27|R|4|3|Relentless+,Press Proven
Kenny Dalglish|Icons|Scotland|CF|STc|90|28|R|4|4|Finesse Shot+,First Touch
Ian Rush|Icons|Wales|ST|STp|88|26|R|3|3|Quick Step+,Finesse Shot
Bobby Moore|Icons|England|CB|CBb|90|25|R|3|2|Anticipate+,Jockey+,Long Ball Pass
Gordon Banks|Icons|England|GK|GK|89|29|R|3|1|Far Reach+,Footwork
Kevin Keegan|Icons|England|CF|STs|88|27|R|4|4|Relentless,Quick Step
Fernando Hierro|Icons|Spain|CB|CBb|88|29|R|4|2|Dead Ball,Long Ball Pass+
David Villa|Icons|Spain|ST|STp|89|28|R|5|4|Finesse Shot+,Quick Step+
Xabi Alonso|Icons|Spain|CDM/CM|DMp|89|28|R|4|3|Long Ball Pass+,Pinged Pass+,Tiki Taka
Fernando Morientes|Icons|Spain|ST|STt|86|26|R|3|3|Power Header+
Emilio Butragueño|Icons|Spain|ST|STs|86|25|R|3|4|Quick Step,Technical
Hidetoshi Nakata|Icons|Japan|CAM|AM|85|25|R|4|4|Incisive Pass,Technical
Henrik Larsson|Icons|Sweden|ST|STp|88|30|R|4|4|Acrobatic+,Finesse Shot
Rui Costa|Icons|Portugal|CAM|AM|89|28|R|4|4|Incisive Pass+,Technical
Deco|Icons|Portugal|CAM/CM|AM|88|27|R|4|4|Tiki Taka+,Technical
Ricardo Carvalho|Icons|Portugal|CB|CBb|87|27|R|3|2|Anticipate+,Jockey
Fernando Redondo|Icons|Argentina|CDM|DMp|88|28|L|4|4|Tiki Taka+,Press Proven
Michel Salgado|Icons|Spain|RB|FBd|85|27|R|3|2|Jockey,Relentless
`;

/* GOAT: prime versions of the all-time greats, in the club shirt of their peak. Same name as any
   base or Icon card, so the auction never puts both versions of one player up in the same game. */
export const GOATS = `
Lionel Messi|Barcelona|Argentina|RW/CF|AM|98|24|L|4|5|Finesse Shot+,Dead Ball+,Technical+,Incisive Pass+,Trickster
Cristiano Ronaldo|Manchester United|Portugal|LW/ST|STp|100|23|R|4|5|Power Shot+,Aerial+,Rapid+,Dead Ball+,Acrobatic
Neymar|Barcelona|Brazil|LW|Wi|94|23|R|5|5|Trickster+,Technical+,Rapid+,Finesse Shot
Ronaldo Nazário|Inter|Brazil|ST|STs|97|21|R|4|5|Rapid+,Finesse Shot+,Trickster+,First Touch
Diego Maradona|Napoli|Argentina|CAM|AM|97|26|L|3|5|Technical+,Trickster+,Incisive Pass+,Dead Ball+
Pelé|Icons|Brazil|CF/CAM|STc|98|29|R|4|5|Finesse Shot+,Power Shot+,Acrobatic+,First Touch+
Zinedine Zidane|Real Madrid|France|CAM|CMp|96|30|R|4|5|Technical+,First Touch+,Incisive Pass+
Ronaldinho|Barcelona|Brazil|LW/CAM|Wi|96|26|R|4|5|Trickster+,Dead Ball+,Incisive Pass+,Technical
Johan Cruyff|Ajax|Netherlands|CF|STc|96|27|R|4|5|Technical+,Incisive Pass+,Trickster+
Thierry Henry|Arsenal|France|ST/LW|STs|95|27|R|4|4|Finesse Shot+,Rapid+,First Touch
Kaká|AC Milan|Brazil|CAM|AM|94|25|R|4|4|Rapid+,Incisive Pass+,Finesse Shot
Paolo Maldini|AC Milan|Italy|CB/LB|CBb|95|28|R|4|2|Anticipate+,Jockey+,Block+
Franz Beckenbauer|Icons|Germany|CB|CBb|95|29|R|4|3|Long Ball Pass+,Anticipate+
Lev Yashin|Icons|Russia|GK|GK|95|30|R|3|1|Far Reach+,Footwork+,Cross Claimer+
`;

/* Prime: great players at their peak, in their peak club. Same name as their current card, so an
   auction never puts both versions of one player up in the same game. */
export const PRIMES = `
Luka Modrić|Real Madrid|Croatia|CM|CMp|93|32|R|4|4|Tiki Taka+,Incisive Pass+,Trivela+
Paul Pogba|Juventus|France|CM|CMb|88|23|R|4|5|Power Shot+,Long Ball Pass+,Technical
Karim Benzema|Real Madrid|France|ST|STc|93|34|R|4|4|Finesse Shot+,First Touch+,Incisive Pass
Robert Lewandowski|Bayern Munich|Poland|ST|STp|93|32|R|4|4|Acrobatic+,Power Shot+,First Touch+
Kevin De Bruyne|Manchester City|Belgium|CM/CAM|CMp|93|29|R|5|4|Incisive Pass+,Whipped Pass+,Power Shot
Toni Kroos|Real Madrid|Germany|CM|CMp|92|28|R|5|3|Long Ball Pass+,Tiki Taka+,Dead Ball
Luis Suárez|Barcelona|Uruguay|ST|STc|93|28|R|4|4|Finesse Shot+,Relentless+,Acrobatic
Manuel Neuer|Bayern Munich|Germany|GK|GK|92|28|R|4|1|Footwork+,Far Reach+
Sergio Ramos|Real Madrid|Spain|CB|CBb|93|30|R|4|3|Aerial+,Bruiser+,Block
Sergio Busquets|Barcelona|Spain|CDM|DMd|90|27|R|4|3|Intercept+,Tiki Taka+
Gerard Piqué|Barcelona|Spain|CB|CBb|89|28|R|3|2|Anticipate+,Aerial
Gareth Bale|Real Madrid|Wales|RW|Wi|91|27|L|3|4|Rapid+,Power Shot+,Aerial
Eden Hazard|Chelsea|Belgium|LW|Wi|91|27|R|4|5|Trickster+,Technical+,Rapid
Arjen Robben|Bayern Munich|Netherlands|RW|Wi|93|30|L|2|4|Finesse Shot+,Rapid+
Franck Ribéry|Bayern Munich|France|LW|Wi|91|30|R|4|5|Trickster+,Rapid
Thomas Müller|Bayern Munich|Germany|CAM/ST|AM|89|30|R|4|3|Incisive Pass+,Relentless
Sergio Agüero|Manchester City|Argentina|ST|STs|91|27|R|4|4|Finesse Shot+,Quick Step+
Virgil van Dijk|Liverpool|Netherlands|CB|CBb|91|28|R|3|2|Anticipate+,Aerial+,Block+
N'Golo Kanté|Chelsea|France|CDM/CM|DMd|90|27|R|3|3|Intercept+,Relentless+
Philipp Lahm|Bayern Munich|Germany|RB/CDM|FBa|91|29|R|4|3|Intercept+,Tiki Taka
Marcelo|Real Madrid|Brazil|LB|FBa|90|30|L|3|4|Technical+,Trickster
Dani Alves|Barcelona|Brazil|RB|FBa|90|28|R|4|4|Whipped Pass+,Relentless
Giorgio Chiellini|Juventus|Italy|CB|CBs|89|32|L|3|2|Bruiser+,Block+
Thiago Silva|Paris Saint-Germain|Brazil|CB|CBb|90|29|R|3|2|Anticipate+,Block
Casemiro|Real Madrid|Brazil|CDM|DMd|89|27|R|3|3|Intercept+,Bruiser+
Ángel Di María|Paris Saint-Germain|Argentina|RW|Wi|89|30|L|3|4|Whipped Pass+,Trivela+
Antoine Griezmann|Atlético Madrid|France|ST/CAM|STc|89|27|L|4|4|Finesse Shot+,Incisive Pass
Sadio Mané|Liverpool|Senegal|LW|Wi|90|27|R|4|4|Rapid+,Finesse Shot
Son Heung-min|Tottenham Hotspur|South Korea|LW/ST|Wi|89|29|R|5|4|Finesse Shot+,Rapid+
Mesut Özil|Arsenal|Germany|CAM|AM|95|26|L|3|4|Incisive Pass+,Technical
Paulo Dybala|Juventus|Argentina|CF/CAM|STc|89|24|L|3|4|Dead Ball+,Finesse Shot+
Kalidou Koulibaly|Napoli|Senegal|CB|CBs|89|28|R|3|2|Bruiser+,Anticipate
Raphaël Varane|Real Madrid|France|CB|CBb|88|25|R|3|2|Anticipate+,Rapid
Marco Reus|Borussia Dortmund|Germany|CAM/LW|AM|88|27|R|4|4|Finesse Shot+,Dead Ball
Riyad Mahrez|Manchester City|Algeria|RW|Wi|86|30|L|4|4|Finesse Shot+,Trickster
Isco|Real Madrid|Spain|CAM|AM|87|25|R|4|4|Technical+,Tiki Taka
David Silva|Manchester City|Spain|CAM|AM|90|28|L|3|4|Incisive Pass+,Tiki Taka+
Fernando Torres|Liverpool|Spain|ST|STs|89|24|R|4|4|Rapid+,Finesse Shot
Edinson Cavani|Paris Saint-Germain|Uruguay|ST|STp|89|29|R|4|3|Aerial+,Relentless+
Radamel Falcao|Atlético Madrid|Colombia|ST|STp|89|26|R|4|4|Acrobatic+,Aerial+

Marc-André ter Stegen|Barcelona|Germany|GK|GKs|90|28|R|4|1|Footwork+,Long Ball Pass+
Ederson|Manchester City|Brazil|GK|GKs|89|27|L|3|1|Long Ball Pass+,Footwork
Hugo Lloris|Tottenham Hotspur|France|GK|GK|87|30|L|3|1|Far Reach+,Footwork
Romelu Lukaku|Inter|Belgium|ST|STt|88|27|L|3|3|Bruiser+,Power Shot+
Pierre-Emerick Aubameyang|Borussia Dortmund|Gabon|ST|STs|88|28|R|4|3|Rapid+,Finesse Shot
Mauro Icardi|Inter|Argentina|ST|STp|87|25|R|3|3|Acrobatic+,Power Header
İlkay Gündoğan|Manchester City|Germany|CM|CMp|87|30|R|4|3|Tiki Taka+,Incisive Pass
Henrikh Mkhitaryan|Borussia Dortmund|Armenia|CAM|AM|86|27|R|4|4|Incisive Pass+,Technical
Marcelo Brozović|Inter|Croatia|CDM|DMp|86|29|R|3|3|Press Proven+,Long Ball Pass
Koke|Atlético Madrid|Spain|CM|CMp|86|27|R|3|3|Long Ball Pass+,Tiki Taka
Sergej Milinković-Savić|Lazio|Serbia|CM|CMb|87|25|R|3|3|Aerial+,Power Shot+
Fabinho|Liverpool|Brazil|CDM|DMd|87|27|R|3|3|Intercept+,Bruiser
Jordan Henderson|Liverpool|England|CM|CMp|86|30|R|3|3|Long Ball Pass+,Relentless
Jordi Alba|Barcelona|Spain|LB|FBa|87|28|L|3|3|Whipped Pass+,Rapid
Kieran Trippier|Atlético Madrid|England|RB|FBa|85|30|R|4|3|Whipped Pass+,Dead Ball+
Aymeric Laporte|Manchester City|Spain|CB|CBb|87|26|L|3|2|Long Ball Pass+,Anticipate
Nicolás Otamendi|Manchester City|Argentina|CB|CBs|85|29|R|3|2|Bruiser+,Aerial
Ivan Perišić|Inter|Croatia|LW|Wi|85|30|R|5|3|Whipped Pass+,Power Shot
Harry Kane|Bayern Munich|England|ST|STc|95|32|R|5|3|Power Shot+,Incisive Pass+,Dead Ball+,Long Ball Pass
Vinícius Júnior|Real Madrid|Brazil|LW|Wi|93|24|R|4|5|Rapid+,Trickster+,Finesse Shot+
Pepe|Real Madrid|Portugal|CB|CBs|87|29|R|3|2|Bruiser+,Aerial,Anticipate
Dani Carvajal|Real Madrid|Spain|RB|FBa|88|25|R|3|3|Jockey+,Relentless,Whipped Pass
James Rodríguez|Real Madrid|Colombia|CAM|AM|88|23|L|3|4|Finesse Shot+,Dead Ball+,Incisive Pass
Thibaut Courtois|Real Madrid|Belgium|GK|GK|91|30|L|3|1|Far Reach+,Footwork+,Cross Claimer
Keylor Navas|Real Madrid|Costa Rica|GK|GK|87|30|R|3|1|Far Reach+,Footwork
Gonzalo Higuaín|Napoli|Argentina|ST|STp|88|28|R|4|3|Finesse Shot+,Quick Step
`;
