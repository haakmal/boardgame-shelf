# Fabric composition example

Open this source page at `/fabric/examples/composition/` in the project's static preview. It reads the starter Games String (`games`) and its title, categories and player-range Fields. Adjust the literal IDs in the HTML for your own schema. No records, styles or settings are installed by opening it.

The scope uses a Thread named `example_games`. Create an optional Filter in Loom with the same String and Thread and add its saved embed above the scope; the existing loader will mount both. The Filter does not need to be inside the scope or to duplicate the collection controller. An optional Counter can use the same Thread. There are no writes.

To use the example as a custom published layout, copy its markup into a theme's `layouts/` folder, declare it in `theme.yaml`, and use `data-knott-string="current"` if the schema is compatible with these Fields. Rebase the asset paths or use `{{base}}` tokens. Keep Regions and Weaves outside the scope. See the [Fabric composition guide](../../../docs/fabric-composition.md).
