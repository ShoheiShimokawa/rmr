import { render, screen } from "@testing-library/react";
import { Book } from "./Book";

test("本の表紙は画面に近づいてから読み込む", () => {
  render(<Book book={{ title: "Sample Book", thumbnail: "https://example.com/cover.png" }} />);

  expect(screen.getByRole("img", { name: "Sample Book" })).toHaveAttribute("loading", "lazy");
});
