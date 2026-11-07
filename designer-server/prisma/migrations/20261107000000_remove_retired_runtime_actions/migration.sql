DELETE FROM "widget_actions" WHERE upper(regexp_replace("action_type", '[_\s-]', '', 'g')) IN ('LOGIN','LOGOUT','REGISTER','SIGNIN','SIGNOUT','MANAGEACCOUNTS');
DELETE FROM "event_handlers" WHERE upper(regexp_replace("action_type", '[_\s-]', '', 'g')) IN ('LOGIN','LOGOUT','REGISTER','SIGNIN','SIGNOUT','MANAGEACCOUNTS');
