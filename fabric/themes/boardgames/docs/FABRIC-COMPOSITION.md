# Fabric composition with Boardgame Shelf

This compatibility release leaves the custom catalogue controller unchanged. The new HTML binding renderer is an opt-in tool for new authored pages and other themes; the Boardgame Shelf controller still owns its existing catalogue and its extra Weaves. Do not mount a second generic binding renderer over the catalogue. Configure the theme through Appearance → Website → Theme configuration, and use the existing shared Thread/Weave APIs for custom controllers. See [Fabric composition](../../../../docs/fabric-composition.md).
