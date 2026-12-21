import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { InlineError, Loading } from "./feedback";

describe("feedback states", () => {
  it("announces loading state accessibly", () => {
    render(<Loading label="Loading tickets" />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading tickets");
  });

  it("announces errors to assistive technology", () => {
    render(<InlineError>Unable to save</InlineError>);
    expect(screen.getByRole("alert")).toHaveTextContent("Unable to save");
  });
});
