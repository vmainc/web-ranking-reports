/// <reference path="../pb_data/types.d.ts" />
migrate((db) => {
  const collection = new Collection({
    "id": "6m9ydrlhn6m64br",
    "created": "2026-12-15 20:59:12.584Z",
    "updated": "2026-12-15 20:59:12.584Z",
    "name": "email_campaigns",
    "type": "base",
    "system": false,
    "schema": [
      {
        "system": false,
        "id": "ltxowpd9",
        "name": "name",
        "type": "text",
        "required": true,
        "presentable": false,
        "unique": false,
        "options": {
          "min": 1,
          "max": 200,
          "pattern": ""
        }
      },
      {
        "system": false,
        "id": "rpn2vcnn",
        "name": "subject",
        "type": "text",
        "required": true,
        "presentable": false,
        "unique": false,
        "options": {
          "min": 1,
          "max": 500,
          "pattern": ""
        }
      },
      {
        "system": false,
        "id": "rjm8ivmg",
        "name": "body_html",
        "type": "text",
        "required": true,
        "presentable": false,
        "unique": false,
        "options": {
          "min": 1,
          "max": 200000,
          "pattern": ""
        }
      },
      {
        "system": false,
        "id": "agrgmuxs",
        "name": "status",
        "type": "select",
        "required": true,
        "presentable": false,
        "unique": false,
        "options": {
          "maxSelect": 1,
          "values": [
            "draft",
            "scheduled",
            "sending",
            "sent"
          ]
        }
      },
      {
        "system": false,
        "id": "zbjxasmh",
        "name": "send_at",
        "type": "text",
        "required": false,
        "presentable": false,
        "unique": false,
        "options": {
          "min": 0,
          "max": 40,
          "pattern": ""
        }
      },
      {
        "system": false,
        "id": "8w5oiwuf",
        "name": "sent_at",
        "type": "text",
        "required": false,
        "presentable": false,
        "unique": false,
        "options": {
          "min": 0,
          "max": 40,
          "pattern": ""
        }
      },
      {
        "system": false,
        "id": "kirbbuq1",
        "name": "created_by",
        "type": "relation",
        "required": true,
        "presentable": false,
        "unique": false,
        "options": {
          "collectionId": "_pb_users_auth_",
          "cascadeDelete": false,
          "minSelect": null,
          "maxSelect": 1,
          "displayFields": [
            "email",
            "name"
          ]
        }
      }
    ],
    "indexes": [
      "CREATE INDEX `idx_email_campaigns_created_by` ON `email_campaigns` (`created_by`)",
      "CREATE INDEX `idx_email_campaigns_status_send` ON `email_campaigns` (\n  `status`,\n  `send_at`\n)"
    ],
    "listRule": "",
    "viewRule": "",
    "createRule": "",
    "updateRule": "",
    "deleteRule": "",
    "options": {}
  });

  return Dao(db).saveCollection(collection);
}, (db) => {
  const dao = new Dao(db);
  const collection = dao.findCollectionByNameOrId("6m9ydrlhn6m64br");

  return dao.deleteCollection(collection);
})
