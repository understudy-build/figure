import type { Preview } from "@storybook/html-vite"

// oxlint-disable-next-line import/no-unassigned-import -- Styles only apply inside Storybook.
import "../stories/plate.css"
export default {
  globalTypes: {
    material: {
      toolbar: {
        title: "Material",
        icon: "paintbrush",
        dynamicTitle: true,
        items: [
          { value: "paper", title: "Paper" },
          { value: "ink", title: "Ink" },
        ],
      },
    },
  },
  initialGlobals: { material: "paper" },
  parameters: {
    layout: "fullscreen",
    options: {
      storySort: {
        order: [
          "Examples",
          "Studies",
          "Data",
          "Animation",
          "Themes",
          "Primitives",
          "Interaction",
          "Frameworks",
        ],
      },
    },
  },
} satisfies Preview
