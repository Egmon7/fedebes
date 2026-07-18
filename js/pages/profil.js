(function () {
  const { session, fillUser, showToast } = AppCommon;
  if (Auth.isAdmin(session)) return;
  const user=Auth.getUserById(session.id)||session, $=(id)=>document.getElementById(id);
  $('profil-name').value=user.name||''; $('profil-email').value=user.email||''; $('profil-role').value=user.roleLabel||session.roleLabel;
  $('profil-form').addEventListener('submit',(e)=>{e.preventDefault();const payload={name:$('profil-name').value.trim(),email:$('profil-email').value.trim()},password=$('profil-password').value.trim();if(password)payload.password=password;const result=Auth.updateUser(session.id,payload);if(!result.ok){showToast(result.error,'error');return;}fillUser();$('profil-password').value='';showToast('Profil mis à jour.');});
})();
