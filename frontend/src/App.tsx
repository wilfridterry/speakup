import { useCallback, useEffect, useState } from "react";
import { tg } from "./tg";
import Home from "./screens/Home";
import NewDeck from "./screens/NewDeck";
import DeckScreen from "./screens/Deck";
import Review from "./screens/Review";
import Practice from "./screens/Practice";
import Monologue from "./screens/Monologue";
import Sounds from "./screens/Sounds";
import Progress from "./screens/Progress";
import Settings from "./screens/Settings";

export type Route =
  | { name: "home" }
  | { name: "new" }
  | { name: "deck"; id: number }
  | { name: "review"; deckId?: number; quick?: boolean }
  | { name: "practice"; deckId?: number }
  | { name: "settings" }
  | { name: "monologue"; deckId?: number }
  | { name: "sounds" }
  | { name: "progress" };

export type Nav = {
  push: (r: Route) => void;
  pop: () => void;
  replace: (r: Route) => void;
};

export default function App() {
  const [stack, setStack] = useState<Route[]>([{ name: "home" }]);
  const route = stack[stack.length - 1];

  const nav: Nav = {
    push: (r) => setStack((s) => [...s, r]),
    pop: () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)),
    replace: (r) => setStack((s) => [...s.slice(0, -1), r]),
  };

  const back = useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), []);

  useEffect(() => {
    const b = tg?.BackButton;
    if (!b) return;
    if (stack.length > 1) b.show();
    else b.hide();
    b.onClick(back);
    return () => b.offClick(back);
  }, [stack.length, back]);

  // every screen starts at the top (otherwise a scrolled-down page hides its header)
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [stack.length, route.name]);

  // key forces a fresh mount (and data reload) each time a screen is shown
  const key = `${stack.length}-${JSON.stringify(route)}`;
  return (
    <div className="app">
      {!tg?.initData && stack.length > 1 && (
        <button className="link back" onClick={back}>
          ← Назад
        </button>
      )}
      {route.name === "home" && <Home key={key} nav={nav} />}
      {route.name === "new" && <NewDeck key={key} nav={nav} />}
      {route.name === "deck" && <DeckScreen key={key} nav={nav} id={route.id} />}
      {route.name === "review" && <Review key={key} nav={nav} deckId={route.deckId} quick={route.quick} />}
      {route.name === "practice" && <Practice key={key} deckId={route.deckId} />}
      {route.name === "settings" && <Settings key={key} />}
      {route.name === "monologue" && <Monologue key={key} deckId={route.deckId} />}
      {route.name === "sounds" && <Sounds key={key} />}
      {route.name === "progress" && <Progress key={key} />}
    </div>
  );
}
