/* ============================================================
   PROFILE.JS - Profile page interactions
   ============================================================ */

'use strict';

function getProfileInitials(name) {
  const safeName = (name || '').trim();

  if (!safeName) return 'U';

  const parts = safeName.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  return safeName.substring(0, 2).toUpperCase();
}

function populateProfileUI() {
  if (!window.currentUser) return;

  const name = window.currentUser.name || 'User Name';
  const email = window.currentUser.email || 'user@example.com';
  const initials = window.currentUser.initials || getProfileInitials(name);

  document.getElementById('profileNameDisplay').textContent = name;
  document.getElementById('profileEmailDisplay').textContent = email;
  document.getElementById('profileAvatarDisplay').textContent = initials;

  document.getElementById('inputName').value = name;
  document.getElementById('inputEmail').value = email;
}

function initProfileState() {
  if (!window.isAuthResolved) return;

  const authContent = document.getElementById('authContent');
  if (!window.isLoggedIn || !window.currentUser) return;
  authContent.style.display = 'block';
  populateProfileUI();
}

async function handleProfileSave() {
  if (!window.isLoggedIn || !window.currentUser?.uid) {
    window.ToastManager?.error('You must be logged in first.');
    return;
  }

  const btn = document.getElementById('saveProfileBtn');
  const newName = document.getElementById('inputName').value.trim();

  if (!newName) {
    window.ToastManager?.error('Please enter your full name.');
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Saving...';
  }

  try {
    const { updateUserFullName } = await import('./firebase.js');
    const result = await updateUserFullName(window.currentUser.uid, newName);

    const appliedName = result?.fullName || newName;
    const newInitials = getProfileInitials(appliedName);

    window.currentUser.name = appliedName;
    window.currentUser.initials = newInitials;

    document.getElementById('profileNameDisplay').textContent = appliedName;
    document.getElementById('profileAvatarDisplay').textContent = newInitials;
    document.getElementById('inputName').value = appliedName;

    if (window.renderNav) {
      window.renderNav('profile.html');
    }

    if (result?.warning) {
      window.ToastManager?.warning(result.warning.message, 5000);
    } else {
      window.ToastManager?.success('Profile updated successfully!');
    }
  } catch (error) {
    console.error('Profile update failed:', error);
    window.ToastManager?.error(error?.message || 'Failed to update profile.');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Save Changes';
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('saveProfileBtn')?.addEventListener('click', handleProfileSave);
  document.getElementById('profileLogoutBtn')?.addEventListener('click', () => window.handleLogout());

  if (window.isAuthResolved) {
    initProfileState();
  }
});

window.initProfileState = initProfileState;
