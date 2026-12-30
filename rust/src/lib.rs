pub mod beat;
pub mod color;
pub mod fft;
pub mod params;
pub mod render;
pub mod scenes;

use core::alloc::Layout;
use std::alloc::{alloc, dealloc};

#[no_mangle]
pub extern "C" fn blood_alloc(size: usize, align: usize) -> *mut u8 {
    let a = align.max(1).next_power_of_two();
    let Ok(layout) = Layout::from_size_align(size.max(1), a) else {
        return core::ptr::null_mut();
    };
    unsafe { alloc(layout) }
}

#[no_mangle]
/// Releases a block returned by [`blood_alloc`].
///
/// # Safety
///
/// `ptr` must be null or a pointer returned by [`blood_alloc`] with the same `size`,
/// and it must not be freed more than once.
pub unsafe extern "C" fn blood_free(ptr: *mut u8, size: usize) {
    if ptr.is_null() {
        return;
    }
    if let Ok(layout) = Layout::from_size_align(size.max(1), 16) {
        unsafe { dealloc(ptr, layout) };
    }
}

#[no_mangle]
pub extern "C" fn state_len() -> u32 {
    render::STATE_LEN as u32
}

#[no_mangle]
/// # Safety
///
/// `state_ptr` must be null or point to `state_len` writable, aligned `f32` values
/// that no other reference aliases for the duration of the call.
pub unsafe extern "C" fn init_state(state_ptr: *mut f32, state_len: usize) {
    if state_ptr.is_null() {
        return;
    }
    let state = unsafe { core::slice::from_raw_parts_mut(state_ptr, state_len) };
    render::init(state);
}

#[no_mangle]
/// # Safety
///
/// `samples_ptr` must be null or point to `samples_len` readable, aligned `f32` values.
/// `state_ptr` must be null or point to `state_len` writable, aligned `f32` values.
/// The two ranges must not overlap, and neither may be aliased by another reference
/// for the duration of the call.
pub unsafe extern "C" fn analyze_audio(
    samples_ptr: *const f32,
    samples_len: usize,
    state_ptr: *mut f32,
    state_len: usize,
    dt_s: f32,
) -> u32 {
    if samples_ptr.is_null() || state_ptr.is_null() {
        return 0;
    }
    let samples = unsafe { core::slice::from_raw_parts(samples_ptr, samples_len) };
    let state = unsafe { core::slice::from_raw_parts_mut(state_ptr, state_len) };
    render::step_audio(samples, state, dt_s)
}

#[no_mangle]
/// # Safety
///
/// `samples_ptr` must be null or point to `samples_len` readable, aligned `f32` values.
/// `pixels_ptr` must be null or point to `pixels_len` writable, aligned bytes.
/// `state_ptr` must be null or point to `state_len` writable, aligned `f32` values.
/// These ranges must not overlap, and none may be aliased by another reference
/// for the duration of the call.
pub unsafe extern "C" fn render_frame(
    samples_ptr: *const f32,
    samples_len: usize,
    pixels_ptr: *mut u8,
    pixels_len: usize,
    state_ptr: *mut f32,
    state_len: usize,
    width: u32,
    height: u32,
    time_s: f32,
    dt_s: f32,
) -> u32 {
    if samples_ptr.is_null() || pixels_ptr.is_null() || state_ptr.is_null() {
        return 0;
    }
    let samples = unsafe { core::slice::from_raw_parts(samples_ptr, samples_len) };
    let pixels = unsafe { core::slice::from_raw_parts_mut(pixels_ptr, pixels_len) };
    let state = unsafe { core::slice::from_raw_parts_mut(state_ptr, state_len) };
    render::render_rgba(samples, pixels, state, width, height, time_s, dt_s)
}


#[no_mangle]
/// # Safety
///
/// `state_ptr` must be null or point to `state_len` writable, aligned `f32` values
/// that no other reference aliases for the duration of the call.
pub unsafe extern "C" fn set_param(state_ptr: *mut f32, state_len: usize, id: u32, value: f32) -> f32 {
    if state_ptr.is_null() {
        return f32::NAN;
    }
    let state = unsafe { core::slice::from_raw_parts_mut(state_ptr, state_len) };
    params::set(state, id, value)
}

#[no_mangle]
/// # Safety
///
/// `state_ptr` must be null or point to `state_len` readable, aligned `f32` values
/// that no other mutable reference aliases for the duration of the call.
pub unsafe extern "C" fn get_param(state_ptr: *const f32, state_len: usize, id: u32) -> f32 {
    if state_ptr.is_null() {
        return f32::NAN;
    }
    let state = unsafe { core::slice::from_raw_parts(state_ptr, state_len) };
    params::get(state, id)
}

#[no_mangle]
/// # Safety
///
/// `state_ptr` must be null or point to `state_len` writable, aligned `f32` values.
/// `values_ptr` must be null or point to `values_len` readable, aligned `f32` values.
/// The two ranges must not overlap, and neither may be aliased by another reference
/// for the duration of the call.
pub unsafe extern "C" fn set_params(
    state_ptr: *mut f32,
    state_len: usize,
    values_ptr: *const f32,
    values_len: usize,
) -> u32 {
    if state_ptr.is_null() || values_ptr.is_null() {
        return 0;
    }
    let state = unsafe { core::slice::from_raw_parts_mut(state_ptr, state_len) };
    let values = unsafe { core::slice::from_raw_parts(values_ptr, values_len) };
    params::apply(state, values)
}
