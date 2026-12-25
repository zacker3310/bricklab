// The tools the studio offers an assistant. No browser here has document.modelContext, so a stand-in takes down the tools
// as they are registered, and the tests call them as a browser would, without its check of the input.

// Before the studio is opened.
export const listenForTools = (page) =>
  page.addInitScript(() => {
    window.e2eTools = {};
    Object.defineProperty(document, 'modelContext', {
      value: { registerTool: (tool) => (window.e2eTools[tool.name] = tool) },
    });
  });
// What a tool answers, or the words it throws.
export const call = (studio, name, input) =>
  studio.page.evaluate(
    async ([name, input]) => {
      try {
        return await window.e2eTools[name].execute(input);
      } catch (error) {
        return { threw: error.message };
      }
    },
    [name, input],
  );
// What a browser is told of a tool.
export const about = (studio, name) =>
  studio.page.evaluate((name) => {
    const { description, inputSchema, annotations } = window.e2eTools[name];
    return { description, inputSchema, annotations };
  }, name);
