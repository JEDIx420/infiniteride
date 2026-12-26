extends RefCounted

static func illuminate(scene: Node3D) -> void:
	var sky_mat := ProceduralSkyMaterial.new()
	sky_mat.sky_top_color = Color("609bbc")
	sky_mat.sky_horizon_color = Color("ffe1b4")
	sky_mat.ground_horizon_color = Color("f8d7aa")
	sky_mat.sky_curve = 0.36
	sky_mat.sun_angle_max = 24.0
	sky_mat.sun_curve = 0.12
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = Sky.new()
	env.sky.sky_material = sky_mat
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("d0e3ef")
	env.ambient_light_energy = 0.66
	env.fog_enabled = true
	env.fog_mode = Environment.FOG_MODE_DEPTH
	env.fog_depth_begin = 28.0
	env.fog_depth_end = 280.0
	env.fog_depth_curve = 1.35
	env.fog_light_color = Color("bed7d3")
	env.fog_sky_affect = 0.08
	var atmosphere := WorldEnvironment.new()
	atmosphere.environment = env
	scene.add_child(atmosphere)
	var light := DirectionalLight3D.new()
	light.light_color = Color("ffe0ad")
	light.light_energy = 1.28
	light.light_angular_distance = 1.6
	light.shadow_enabled = true
	light.directional_shadow_max_distance = 95
	scene.add_child(light)
	light.look_at(Vector3(0.58, -0.5, 1.0), Vector3.UP)
