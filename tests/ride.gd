extends SceneTree
## Exercise the scene and its normal key bindings without touching the player's save.

const Ride := preload("res://game/ride.gd")
const Journal := preload("res://game/world/journal.gd")
const SCENE := preload("res://game/ride.tscn")
const DT := 1.0 / 60.0
var failures := 0


func _initialize() -> void:
	_run.call_deferred()


func _check(ok: bool, why: String) -> void:
	if not ok:
		failures += 1
		push_error(why)


func _key(ride: Ride, code: Key) -> void:
	var event := InputEventKey.new()
	event.keycode = code
	event.pressed = true
	ride._unhandled_input(event)


func _run() -> void:
	var ride: Ride = SCENE.instantiate()
	ride.persist = false
	root.add_child(ride)
	ride.set_physics_process(false)
	await process_frame
	_check(ride.hud.size.x > 0 and ride.camera.current, "Camera or dashboard missing")
	_check(_trip(ride), "Ride checks aborted")
	_check(_round_trip(ride), "Save checks aborted")
	_key(ride, KEY_M)
	await process_frame
	_check(ride.map_open, "Map did not open")
	var paused := ride.bike
	ride._physics_process(DT)
	_check(ride.bike == paused, "Opening the map moved the bike")
	_key(ride, KEY_ESCAPE)
	_check(not ride.map_open, "Map did not close")
	ride.free()
	print("Ride checks passed" if failures == 0 else "%d ride checks failed" % failures)
	quit(0 if failures == 0 else 1)


func _trip(ride: Ride) -> bool:
	var cafe := ride.roads.stop(Vector2i.ZERO)
	var boundary := Journal.new()
	boundary.observe(cafe.position + Vector3.RIGHT * (Journal.SIGHT + 0.2), [cafe])
	_check(boundary.places.is_empty(), "Outside the discovery radius")
	boundary.observe(cafe.position + Vector3.RIGHT * (Journal.SIGHT - 0.2), [cafe])
	_check(boundary.places.has(cafe.id), "Short final step failed to reveal cafe")
	_check(ride.buildings.has(cafe.id), "The cafe did not load")
	_check(not ride.journal.places.has(cafe.id), "Loading a stop revealed it on the map")
	_check(ride.journal.knows(ride.bike), "Spawn missing from discovery")
	_check(not ride.journal.knows(ride.roads.junction(Vector2i.ZERO)), "Fork visible at spawn")
	_check(not ride._blocked(cafe.position, 0.3), "Storefront is inaccessible")
	_check(ride._blocked(cafe.position + Vector3.FORWARD.rotated(Vector3.UP, cafe.yaw) * 4, 0.3),
		"Building footprint is passable")
	for i in 148:
		ride.drive(1.0, 0, false, DT)
		ride._stream()
		ride._present(DT)
	_key(ride, KEY_E)
	_check(not ride.walking, "Dismounted at speed")
	for i in 80:
		ride.drive(0, 0, true, DT)
		ride._stream()
	_check(ride.bike.z < -16 and ride.journal.distance > 16, "The motorcycle did not advance")
	_check(ride.journal.places.has(cafe.id), "Riding past the cafe should reveal it")
	_check(not ride.journal.knows(ride.roads.junction(Vector2i.ZERO)), "Distant fork was revealed")
	var parked := ride.bike
	_key(ride, KEY_E)
	_check(ride.walking and ride.walker != parked, "Unable to park")
	for i in 120:
		ride.walk(1.0, 0.0, false, DT)
		ride._stream()
		ride._present(DT)
	_check(ride.bike == parked, "Bike moved with pedestrian")
	_key(ride, KEY_E)
	_check(ride.walking, "Remounted a distant motorcycle")
	_key(ride, KEY_C)
	_check(ride.lens and not ride.actor._rider.visible and ride.actor._bike.visible,
		"Viewfinder must hide the walker, leave the bike visible")
	_key(ride, KEY_C)
	_check(not ride.lens and ride.actor._rider.visible, "Could not put the camera away")
	for i in 120:
		ride.walk(-1.0, 0.0, false, DT)
	_key(ride, KEY_E)
	_check(not ride.walking and ride.bike == parked, "Failed to remount where parked")
	for i in 45:
		ride.drive(1.0, 1.0, false, DT)
	_check(ride.heading > 0 and ride.bike.x < parked.x, "Left turn moved in the wrong direction")
	return true


func _round_trip(ride: Ride) -> bool:
	var path := "user://test-trip-%d.save" % OS.get_process_id()
	var loaded := Journal.new()
	_check(ride.journal.save_trip(ride.WORLD_SEED, ride.bike, ride.heading, path) == OK, "Save failed")
	_check(loaded.load_trip(ride.WORLD_SEED + 1, path).is_empty(), "Loaded the wrong world seed")
	var restored := loaded.load_trip(ride.WORLD_SEED, path)
	_check(restored.bike == ride.bike and is_equal_approx(restored.heading, ride.heading),
		"Could not resume at the motorcycle")
	_check(loaded.explored == ride.journal.explored and loaded.places == ride.journal.places
		and is_equal_approx(loaded.distance, ride.journal.distance), "Journal lost progress")
	_check(loaded.save_trip(ride.WORLD_SEED, Vector3.ZERO, 0, path) == OK, "Second save failed")
	_check(loaded.load_trip(ride.WORLD_SEED, path).bike == Vector3.ZERO, "Overwritten save stale")
	DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
	return true
