extends Node3D
## A travelling musician and a loaded road bike, modelled in metres.
## Primitive parts are combined by moving joint at setup, never rebuilt in pose().

const INK := Color("192531")
const STEEL := Color("91a6ac")
const ENAMEL := Color("087479")
const IVORY := Color("ffe7b1")
const SADDLE := Color("743d2d")
const COAT := Color("efa22b")
const DENIM := Color("2b4452")
const TYRE_RADIUS := 0.34
const AXLE_Z := 0.72

var _bike: Node3D
var _rider: Node3D
var _wheels: Array[Node3D] = []
var _torso: Node3D
var _limbs: Array[Dictionary] = []
var _step := 0.0

var _paint := StandardMaterial3D.new()
var _cube := BoxMesh.new()
var _orb := SphereMesh.new()
var _rod := CylinderMesh.new()
var _batch := SurfaceTool.new()
var _base_index := 0


func setup() -> void:
	_paint.vertex_color_use_as_albedo = true
	_paint.vertex_color_is_srgb = true
	_paint.roughness = 0.66
	_cube.size = Vector3.ONE
	_orb.radial_segments = 14
	_orb.rings = 8
	_rod.top_radius = 1
	_rod.bottom_radius = 1
	_rod.radial_segments = 10
	_rod.height = 1
	_batch.begin(Mesh.PRIMITIVE_TRIANGLES)

	_bike = Node3D.new()
	_rider = Node3D.new()
	add_child(_bike)
	add_child(_rider)
	_make_bike()
	_make_torso()
	for side in [-1, 1]:
		_make_limbs(side)
	pose(Vector3.ZERO, 0, 0, 0, Vector3.ZERO, 0, true, 0, 0)


func pose(bike_position: Vector3, bike_yaw: float, lean: float, speed: float,
		walker_position: Vector3, walker_yaw: float, riding: bool, walk_speed: float,
		delta: float) -> void:
	_bike.position = bike_position
	_bike.rotation = Vector3(0, bike_yaw, lean if riding else 0.095)
	for wheel in _wheels:
		wheel.rotate_x(-speed * delta / TYRE_RADIUS)

	var stride := clampf(absf(walk_speed) / 1.8, 0.0, 1.0)
	_step = fposmod(_step + walk_speed * delta * 4.65, TAU)
	var swing := sin(_step) * stride
	if riding:
		_rider.transform = _bike.transform.translated_local(Vector3(0, 0.92, 0.1))
		_torso.rotation = Vector3(-0.24, 0, 0)
	else:
		# Hips are lowest when the boots are farthest apart.
		_rider.position = walker_position + Vector3.UP * (0.95 - 0.041 * swing * swing)
		_rider.rotation = Vector3(0, walker_yaw, 0)
		_torso.rotation = Vector3(-0.07 * stride, cos(_step) * 0.08 * stride, 0)

	for limb in _limbs:
		var side: int = limb.side
		var reach := swing * side
		# A joint's positive X rotation carries its lower end forward (-Z).
		limb.thigh.rotation = Vector3(0.79, 0, side * 0.31) if riding else Vector3(0.38 * reach, 0, 0)
		limb.shin.rotation.x = -1.5 if riding else -0.48 * maxf(0, cos(_step) * stride * side)
		limb.boot.rotation.x = 0.71 if riding else -0.26 * reach
		limb.arm.rotation = Vector3(0.84, 0, side * 0.36) if riding else Vector3(-0.33 * reach, 0, side * 0.09)
		limb.sleeve.rotation.x = 0.72 if riding else 0.19


func _make_bike() -> void:
	var tyre := TorusMesh.new()
	tyre.outer_radius = TYRE_RADIUS
	tyre.inner_radius = 0.213
	tyre.rings = 32
	tyre.ring_segments = 10
	_stamp(tyre, Color("17202a"), Vector3.ZERO, Vector3.ONE, Basis(Vector3.BACK, PI / 2))
	tyre.outer_radius = 0.224
	tyre.inner_radius = 0.199
	_stamp(tyre, STEEL, Vector3.ZERO, Vector3.ONE, Basis(Vector3.BACK, PI / 2))
	_tube(Vector3(-0.1, 0, 0), Vector3(0.1, 0, 0), 0.073, STEEL)
	for i in range(20):
		var spoke := Vector3.UP.rotated(Vector3.RIGHT, i * TAU / 20)
		_tube(Vector3(0.045 * (-1 if i % 2 else 1), 0, 0), spoke * 0.21, 0.005, STEEL)
	var front := _finish(_bike, Vector3(0, TYRE_RADIUS, -AXLE_Z))
	var rear := MeshInstance3D.new()
	rear.mesh = front.mesh
	rear.position = Vector3(0, TYRE_RADIUS, AXLE_Z)
	_bike.add_child(rear)
	_wheels.assign([front, rear])

	# Mudguards wrap partway around each tyre.
	for sign_z in [-1, 1]:
		for i in range(12):
			var angle: float = (i - 5.5) * 0.19 + sign_z * 0.085
			var hub := Vector3(0, TYRE_RADIUS, sign_z * AXLE_Z)
			_box(hub + Vector3.UP.rotated(Vector3.RIGHT, angle) * 0.375,
					Vector3(0.174, 0.028, 0.075), ENAMEL, angle)

	# Frame, cylinder fins, seat and tank.
	_box(Vector3(0, 0.465, -0.09), Vector3(0.32, 0.3, 0.375), INK)
	for i in range(5):
		_box(Vector3(0, 0.57 + i * 0.032, -0.17), Vector3(0.36, 0.018, 0.24), STEEL)
	_tube(Vector3(-0.195, 0.47, 0), Vector3(0.195, 0.47, 0), 0.136, STEEL)
	_box(Vector3(0, 0.57, 0.221), Vector3(0.269, 0.273, 0.269), INK)
	_box(Vector3(0, 0.61, 0.236), Vector3(0.285, 0.154, 0.207), ENAMEL)
	_box(Vector3(0, 0.738, 0.24), Vector3(0.31, 0.08, 0.88), INK)
	_box(Vector3(0, 0.8, 0.23), Vector3(0.33, 0.083, 0.69), SADDLE)
	_ball(Vector3(0, 0.844, -0.285), Vector3(0.215, 0.167, 0.293), ENAMEL)
	_ball(Vector3(0, 0.962, -0.284), Vector3(0.045, 0.057, 0.215), IVORY)
	_tube(Vector3(0, 0.95, -0.56), Vector3(0, 0.95, -0.73), 0.125, INK)
	_tube(Vector3(0, 0.95, -0.73), Vector3(0, 0.95, -0.755), 0.105, IVORY)
	_tube(Vector3(-0.41, 1.044, -0.46), Vector3(0.41, 1.044, -0.46), 0.026, INK)

	for side in [-1, 1]:
		var fork := Vector3(side * 0.106, TYRE_RADIUS, -AXLE_Z)
		_tube(fork, Vector3(side * 0.106, 1.044, -0.46), 0.034, STEEL)
		_tube(Vector3(side * 0.31, 1.044, -0.46), Vector3(side * 0.458, 1.24, -0.5), 0.011, INK)
		_ball(Vector3(side * 0.46, 1.251, -0.5), Vector3(0.084, 0.052, 0.025), STEEL)
		var axle := Vector3(side * 0.113, TYRE_RADIUS, AXLE_Z)
		_tube(axle, Vector3(side * 0.154, 0.73, 0.29), 0.03, STEEL)
		_tube(axle, Vector3(side * 0.13, 0.415, 0), 0.039, INK)
		_tube(Vector3(side * 0.09, 0.4, -0.186), Vector3(side * 0.09, 0.9, -0.496), 0.028, INK)
		_tube(Vector3(side * 0.089, 0.276, 0.02), Vector3(side * 0.285, 0.226, 0.02), 0.019, INK)
		var pipe := Vector3(side * 0.247, 0.269, 0.214)
		var tip := Vector3(side * 0.247, 0.356, 0.942)
		_tube(Vector3(side * 0.154, 0.531, -0.272), pipe, 0.038, STEEL)
		_tube(pipe, tip, 0.058, STEEL)
		_tube(tip, tip + Vector3.BACK * 0.008, 0.042, INK)
		# Two leather panniers with brass buckles.
		var bag := Vector3(side * 0.277, 0.626, 0.623)
		_box(bag, Vector3(0.229, 0.356, 0.41), SADDLE)
		_box(bag + Vector3.UP * 0.14, Vector3(0.239, 0.104, 0.428), Color("a85a39"))
		_box(bag, Vector3(0.045, 0.386, 0.435), INK)
		_box(bag + Vector3(0, 0.045, 0.22), Vector3(0.06, 0.043, 0.016), IVORY)
		_ball(Vector3(side * 0.134, 0.743, 0.918), Vector3(0.038, 0.036, 0.041), Color("ff9a23"))
	_box(Vector3(0, 0.71, 0.881), Vector3(0.206, 0.134, 0.109), INK)
	_box(Vector3(0, 0.733, 0.941), Vector3(0.157, 0.061, 0.014), Color("ff4130"))
	_box(Vector3(0, 0.614, 1.007), Vector3(0.183, 0.092, 0.019), IVORY, -0.65)
	_finish(_bike)


func _make_torso() -> void:
	_ball(Vector3.ZERO, Vector3(0.192, 0.114, 0.148), DENIM)
	_tube(Vector3(0, 0.023, 0), Vector3(0, 0.45, 0), 0.16, COAT)
	_ball(Vector3(0, 0.326, 0), Vector3(0.214, 0.237, 0.153), COAT)
	_tube(Vector3(0, 0.013, 0), Vector3(0, 0.065, 0), 0.165, SADDLE)
	_tube(Vector3(0, 0.495, 0), Vector3(0, 0.647, 0), 0.12, INK)
	_ball(Vector3(0, 0.541, 0), Vector3(0.159, 0.058, 0.157), Color("bf482f"))
	# Cream helmet and tinted visor.
	_ball(Vector3(0, 0.714, 0), Vector3(0.163, 0.174, 0.182), IVORY)
	_ball(Vector3(0, 0.716, 0), Vector3(0.05, 0.182, 0.193), ENAMEL)
	_ball(Vector3(0, 0.697, -0.067), Vector3(0.166, 0.089, 0.153), INK)
	_tube(Vector3(-0.169, 0.7, 0), Vector3(0.169, 0.7, 0), 0.041, SADDLE)
	# Rangefinder on a sling.
	_tube(Vector3(-0.129, 0.505, -0.116), Vector3(0.14, 0.206, -0.181), 0.017, SADDLE)
	_box(Vector3(0.14, 0.21, -0.166), Vector3(0.168, 0.115, 0.081), INK)
	_box(Vector3(0.14, 0.26, -0.166), Vector3(0.168, 0.024, 0.085), STEEL)
	_tube(Vector3(0.14, 0.213, -0.201), Vector3(0.14, 0.213, -0.256), 0.048, STEEL)
	_tube(Vector3(0.14, 0.213, -0.256), Vector3(0.14, 0.213, -0.261), 0.038, INK)
	# A dark, bound guitar case leaning across one shoulder.
	var lower := Vector3(-0.133, 0.129, 0.214)
	var upper := Vector3(0.291, 0.927, 0.214)
	var mid := lower.lerp(upper, 0.26)
	for i in range(2):
		var trim := 0.012 * (1 - i)
		var tone := Color("c89058") if i == 0 else INK
		_tube(mid, upper, 0.058 + trim, tone)
		_ball(upper, Vector3(0.068 + trim, 0.085 + trim, 0.066), tone)
		_ball(lower, Vector3(0.184 + trim, 0.189 + trim, 0.077 - trim), tone)
		_ball(mid, Vector3(0.141 + trim, 0.146 + trim, 0.077 - trim), tone)
		mid.z += 0.019
		lower.z += 0.019
		upper.z += 0.019
	# Travel patches on the case.
	_ball(lower + Vector3(-0.018, 0.033, 0.056), Vector3(0.055, 0.055, 0.015), Color("ed6438"))
	_box(lower + Vector3(0.017, -0.036, 0.057), Vector3(0.119, 0.027, 0.013), IVORY)
	_torso = _finish(_rider)


func _make_limbs(side: int) -> void:
	var arm := _segment(_torso, Vector3(side * 0.198, 0.462, 0), 0.304, 0.083, COAT)
	_tube(Vector3(0, -0.22, 0), Vector3(0, -0.26, 0), 0.069, SADDLE)
	_ball(Vector3(0, -0.303, 0), Vector3(0.062, 0.088, 0.062), INK)
	var sleeve := _segment(arm, Vector3(0, -0.304, 0), 0.236, 0.069, COAT)
	var thigh := _segment(_rider, Vector3(side * 0.105, 0, 0), 0.445, 0.087, DENIM)
	_tube(Vector3(0, -0.321, 0), Vector3(0, -0.41, 0), 0.073, SADDLE)
	var shin := _segment(thigh, Vector3(0, -0.445, 0), 0.4, 0.07, DENIM)
	_box(Vector3(0, -0.017, -0.058), Vector3(0.136, 0.128, 0.256), SADDLE)
	_box(Vector3(0, -0.087, -0.058), Vector3(0.14, 0.031, 0.266), INK)
	var boot := _finish(shin, Vector3(0, -0.4, 0))
	_limbs.append({"side": side, "arm": arm, "sleeve": sleeve, "thigh": thigh, "shin": shin, "boot": boot})


func _segment(parent: Node3D, start: Vector3, length: float, radius: float, tone: Color) -> Node3D:
	_ball(Vector3.ZERO, Vector3.ONE * radius, tone)
	_tube(Vector3.ZERO, Vector3.DOWN * length, radius, tone)
	return _finish(parent, start)


func _box(center: Vector3, size: Vector3, color: Color, pitch := 0.0) -> void:
	_stamp(_cube, color, center, size, Basis(Vector3.RIGHT, pitch))


func _ball(center: Vector3, radii: Vector3, color: Color) -> void:
	_stamp(_orb, color, center, radii * 2.0)


func _tube(a: Vector3, b: Vector3, radius: float, color: Color) -> void:
	var axis := Basis(Quaternion(Vector3.UP, (b - a).normalized()))
	_stamp(_rod, color, (a + b) * 0.5, Vector3(radius, a.distance_to(b), radius), axis)


func _stamp(mesh: PrimitiveMesh, color: Color, center: Vector3, size: Vector3, basis_: Basis = Basis.IDENTITY) -> void:
	var arrays := mesh.get_mesh_arrays()
	var vertices: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
	var normals: PackedVector3Array = arrays[Mesh.ARRAY_NORMAL]
	for i in vertices.size():
		_batch.set_color(color)
		_batch.set_normal(basis_ * (normals[i] / size).normalized())
		_batch.add_vertex(center + basis_ * (vertices[i] * size))
	for index in arrays[Mesh.ARRAY_INDEX]:
		_batch.add_index(_base_index + index)
	_base_index += vertices.size()


func _finish(parent: Node3D, offset := Vector3.ZERO) -> MeshInstance3D:
	var part := MeshInstance3D.new()
	_batch.set_material(_paint)
	part.mesh = _batch.commit()
	part.position = offset
	parent.add_child(part)
	_batch.begin(Mesh.PRIMITIVE_TRIANGLES)
	_base_index = 0
	return part


func show_traveller(enabled: bool) -> void:
	_rider.visible = enabled
