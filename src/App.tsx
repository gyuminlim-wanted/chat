import { createStore, useStore } from "./state";

const store = createStore({ count: 0 });

function App() {
  const count = useStore(store, (state) => state.count);

  return (
    <div>
      <h1>Counter</h1>
      <p>{count}</p>
      <button onClick={() => store.count++}>+</button>
      <button onClick={() => store.count--}>-</button>
    </div>
  );
}

export default App;
