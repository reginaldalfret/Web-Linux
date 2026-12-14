# Wayland Protocol Compatibility

Implemented and verified in-guest (`p350-wayland-compositor` <-> `p350-wayland-client`):
- `wl_display` (`get_registry`, `sync` -> `wl_callback.done`)
- `wl_registry` (`global` advertisements, `bind`)
- `wl_compositor` (`create_surface`)
- `wl_shm` (`create_pool`), `wl_shm_pool` (`create_buffer`)
- `wl_surface` (`attach`, `commit`)
- `xdg_wm_base` (`get_xdg_surface` handshake)

Remaining protocols (`wl_seat` key/pointer forwarding, `xdg_toplevel` resize/move, `zwlr_layer_shell_v1`, `wl_data_device`) are **NOT IMPLEMENTED** yet.
