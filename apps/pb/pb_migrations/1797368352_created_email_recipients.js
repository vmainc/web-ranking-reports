/// <reference path="../pb_data/types.d.ts" />
migrate((db) => {
  const collection = new Collection({
    "id": "2gyonum7gsql453",
    "created": "2026-12-15 20:59:12.639Z",
    "updated": "2026-12-15 20:59:12.639Z",
    "name": "email_recipients",
    "type": "base",
    "system": false,
    "schema": [
      {
        "system": false,
        "id": "pqkn1fhy",
        "name": "campaign",
        "type": "relation",
        "required": true,
        "presentable": false,
        "unique": false,
        "options": {
          "collectionId": "6m9ydrlhn6m64br",
          "cascadeDelete": true,
          "minSelect": null,
          "maxSelect": 1,
          "displayFields": [
            "name",
            "subject"
          ]
        }
      },
      {
        "system": false,
        "id": "tjpromza",
        "name": "contact",
        "type": "relation",
        "required": true,
        "presentable": false,
        "unique": false,
        "options": {
          "collectionId": "44tmwrwuophbsqk",
          "cascadeDelete": false,
          "minSelect": null,
          "maxSelect": 1,
          "displayFields": [
            "name",
            "email"
          ]
        }
      },
      {
        "system": false,
        "id": "61seyp6u",
        "name": "email",
        "type": "text",
        "required": true,
        "presentable": false,
        "unique": false,
        "options": {
          "min": 3,
          "max": 320,
          "pattern": ""
        }
      },
      {
        "system": false,
        "id": "elauwjun",
        "name": "status",
        "type": "select",
        "required": true,
        "presentable": false,
        "unique": false,
        "options": {
          "maxSelect": 1,
          "values": [
            "pending",
            "sent",
            "failed"
          ]
        }
      },
      {
        "system": false,
        "id": "xzetwtsw",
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
      }
    ],
    "indexes": [
      "CREATE INDEX `idx_email_recipients_campaign` ON `email_recipients` (`campaign`)",
      "CREATE INDEX `idx_email_recipients_campaign_status` ON `email_recipients` (\n  `campaign`,\n  `status`\n)"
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
  const collection = dao.findCollectionByNameOrId("2gyonum7gsql453");

  return dao.deleteCollection(collection);
})
