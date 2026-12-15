/* Managers for My XI. `atk` lifts your expected goals, `def` cuts the opponent's (0.10 ≈ 10%).
   Every outfield player or keeper from the manager's country adds a little strength (see managerLink in engine/xi.ts).
   Boosts and prices are this game's own. */
export interface Manager { id: string; name: string; nation: string; style: string; atk: number; def: number; price: number }
export const MANAGERS: Manager[] = [
  { id: "scaloni", name: "Lionel Scaloni", nation: "Argentina", style: "Balanced", atk: .05, def: .05, price: 20_000 },
  { id: "deschamps", name: "Didier Deschamps", nation: "France", style: "Tournament know-how", atk: .02, def: .08, price: 20_000 },
  { id: "nagelsmann", name: "Julian Nagelsmann", nation: "Germany", style: "Front-foot pressing", atk: .08, def: .02, price: 20_000 },
  { id: "emery", name: "Unai Emery", nation: "Spain", style: "High line", atk: .06, def: .05, price: 30_000 },
  { id: "tuchel", name: "Thomas Tuchel", nation: "Germany", style: "Control", atk: .04, def: .09, price: 40_000 },
  { id: "conte", name: "Antonio Conte", nation: "Italy", style: "Wing-backs and grit", atk: .04, def: .10, price: 50_000 },
  { id: "alonso", name: "Xabi Alonso", nation: "Spain", style: "Patient build-up", atk: .08, def: .06, price: 50_000 },
  { id: "simeone", name: "Diego Simeone", nation: "Argentina", style: "Low block", atk: 0, def: .16, price: 60_000 },
  { id: "flick", name: "Hansi Flick", nation: "Germany", style: "All-out attack", atk: .17, def: 0, price: 70_000 },
  { id: "arteta", name: "Mikel Arteta", nation: "Spain", style: "Set pieces and control", atk: .06, def: .11, price: 70_000 },
  { id: "klopp", name: "Jürgen Klopp", nation: "Germany", style: "Heavy metal football", atk: .16, def: .03, price: 90_000 },
  { id: "mourinho", name: "José Mourinho", nation: "Portugal", style: "Park the bus", atk: .01, def: .18, price: 90_000 },
  { id: "luis-enrique", name: "Luis Enrique", nation: "Spain", style: "Relentless press", atk: .14, def: .06, price: 110_000 },
  { id: "ancelotti", name: "Carlo Ancelotti", nation: "Italy", style: "Calm and flexible", atk: .10, def: .11, price: 130_000 },
  { id: "guardiola", name: "Pep Guardiola", nation: "Spain", style: "Tiki-taka", atk: .16, def: .07, price: 150_000 },
  { id: "ferguson", name: "Alex Ferguson", nation: "Scotland", style: "Never beaten", atk: .13, def: .11, price: 150_000 },
  { id: "zidane", name: "Zinedine Zidane", nation: "France", style: "Big-game calm", atk: .13, def: .08, price: 130_000 },
  { id: "wenger", name: "Arsène Wenger", nation: "France", style: "Invincible passing", atk: .13, def: .05, price: 90_000 },
  { id: "cruyff", name: "Johan Cruyff", nation: "Netherlands", style: "Total football", atk: .18, def: .04, price: 130_000 },
  { id: "sacchi", name: "Arrigo Sacchi", nation: "Italy", style: "High defensive line", atk: .07, def: .14, price: 110_000 },
  { id: "capello", name: "Fabio Capello", nation: "Italy", style: "Iron discipline", atk: .04, def: .15, price: 90_000 },
  { id: "del-bosque", name: "Vicente del Bosque", nation: "Spain", style: "Possession control", atk: .08, def: .11, price: 90_000 },
  { id: "van-gaal", name: "Louis van Gaal", nation: "Netherlands", style: "Positional play", atk: .09, def: .08, price: 70_000 },
  { id: "low", name: "Joachim Löw", nation: "Germany", style: "Fluid attack", atk: .12, def: .05, price: 70_000 },
  { id: "slot", name: "Arne Slot", nation: "Netherlands", style: "Controlled tempo", atk: .09, def: .06, price: 60_000 },
  { id: "kompany", name: "Vincent Kompany", nation: "Belgium", style: "Man-to-man press", atk: .12, def: .03, price: 60_000 },
  { id: "inzaghi", name: "Simone Inzaghi", nation: "Italy", style: "Wing-back overloads", atk: .08, def: .08, price: 60_000 },
  { id: "bielsa", name: "Marcelo Bielsa", nation: "Argentina", style: "Non-stop running", atk: .13, def: 0, price: 50_000 },
  { id: "pochettino", name: "Mauricio Pochettino", nation: "Argentina", style: "Young and intense", atk: .08, def: .04, price: 40_000 },
  { id: "amorim", name: "Ruben Amorim", nation: "Portugal", style: "Back three", atk: .05, def: .05, price: 20_000 },
  { id: "ted-lasso", name: "Ted Lasso", nation: "USA", style: "Believe", atk: .12, def: .06, price: 80_000 },
  { id: "coach-beard", name: "Coach Beard", nation: "USA", style: "Reads everything", atk: .06, def: .11, price: 70_000 },
];
export const getManager = (id: string | undefined) => MANAGERS.find((m) => m.id === id);
