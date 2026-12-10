
window.onload = function() {
  // Build a system
  let url = window.location.search.match(/url=([^&]+)/);
  if (url && url.length > 1) {
    url = decodeURIComponent(url[1]);
  } else {
    url = window.location.origin;
  }
  let options = {
  "swaggerDoc": {
    "openapi": "3.0.0",
    "paths": {
      "/api/v1/user/login": {
        "post": {
          "operationId": "UserController_loginUserController",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/LoginDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/AuthTokenResponseDto"
                  }
                }
              }
            }
          },
          "tags": [
            "User"
          ]
        }
      },
      "/api/v1/user/forgetPassword": {
        "post": {
          "operationId": "UserController_forgetPasswordController",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ForgetPasswordDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "tags": [
            "User"
          ]
        }
      },
      "/api/v1/user/requestNewAccessTokenWithRefreshToken": {
        "post": {
          "operationId": "UserController_newTokenWithRefreshTokenController",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/RefreshTokenDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/AuthTokenResponseDto"
                  }
                }
              }
            }
          },
          "tags": [
            "User"
          ]
        }
      },
      "/api/v1/user/getUser": {
        "get": {
          "operationId": "UserController_getUserController",
          "parameters": [],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetUserResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "User"
          ]
        }
      },
      "/api/v1/user/userEditProfile": {
        "put": {
          "operationId": "UserController_userEditProfile",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/UpdateUserProfileDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/UpdateProfileResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "User"
          ]
        }
      },
      "/api/v1/user/management/getUserById": {
        "get": {
          "operationId": "UserController_getUserByIdController",
          "parameters": [
            {
              "name": "userId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetUserResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "User"
          ]
        }
      },
      "/api/v1/user/management/responsibleAdvisors": {
        "get": {
          "operationId": "UserController_getResponsibleAdvisorsController",
          "parameters": [
            {
              "name": "userId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "Who looks after a person (request / lead forms: «مشتریِ X است»).",
          "tags": [
            "User"
          ]
        }
      },
      "/api/v1/user/management/getUsersList": {
        "get": {
          "operationId": "UserController_getUsersListController",
          "parameters": [
            {
              "name": "role",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "personnel",
                  "customer"
                ]
              }
            },
            {
              "name": "search",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "isActive",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "createdAfter",
              "required": false,
              "in": "query",
              "schema": {
                "format": "date-time",
                "type": "string"
              }
            },
            {
              "name": "createdBefore",
              "required": false,
              "in": "query",
              "schema": {
                "format": "date-time",
                "type": "string"
              }
            },
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 10,
                "type": "number"
              }
            },
            {
              "name": "userRole",
              "required": false,
              "in": "query",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/UsersListResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "User"
          ]
        }
      },
      "/api/v1/user/management/searchRegistrationCustomers": {
        "get": {
          "operationId": "UserController_searchRegistrationCustomers",
          "parameters": [
            {
              "name": "role",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "personnel",
                  "customer"
                ]
              }
            },
            {
              "name": "search",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "isActive",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "createdAfter",
              "required": false,
              "in": "query",
              "schema": {
                "format": "date-time",
                "type": "string"
              }
            },
            {
              "name": "createdBefore",
              "required": false,
              "in": "query",
              "schema": {
                "format": "date-time",
                "type": "string"
              }
            },
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 10,
                "type": "number"
              }
            },
            {
              "name": "userRole",
              "required": false,
              "in": "query",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "User"
          ]
        }
      },
      "/api/v1/user/management/editPermission": {
        "patch": {
          "operationId": "UserController_editUserPermission",
          "parameters": [
            {
              "name": "userId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EditPermissionsBodyDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "User"
          ]
        }
      },
      "/api/v1/user/management/editProfile": {
        "patch": {
          "operationId": "UserController_editUserPassword",
          "parameters": [
            {
              "name": "userId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EditUserProfileDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "User"
          ]
        }
      },
      "/api/v1/user/management/editStatus": {
        "patch": {
          "operationId": "UserController_updateStatus",
          "parameters": [
            {
              "name": "userId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EditUserStatusDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "User"
          ]
        }
      },
      "/api/v1/user/owner/create": {
        "post": {
          "operationId": "UserController_createOwner",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CreateOwnerDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "User"
          ]
        }
      },
      "/api/v1/user/owner/edit": {
        "patch": {
          "operationId": "UserController_updateOwner",
          "parameters": [
            {
              "name": "userId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EditOwnerDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "User"
          ]
        }
      },
      "/api/v1/user/owner/get": {
        "get": {
          "operationId": "UserController_getOwner",
          "parameters": [
            {
              "name": "userId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetOwnerResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "User"
          ]
        }
      },
      "/api/v1/user/owner/getList": {
        "get": {
          "operationId": "UserController_getOwnersList",
          "parameters": [
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 10,
                "type": "number"
              }
            },
            {
              "name": "search",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "isOwner",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "categoryId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetOwnersListResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "User"
          ]
        }
      },
      "/api/v1/user/management/createCustomer": {
        "post": {
          "operationId": "UserController_create",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CreateCustomerDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "User"
          ]
        }
      },
      "/api/v1/user/management/getCustomerList": {
        "get": {
          "operationId": "UserController_getCustomerList",
          "parameters": [
            {
              "name": "search",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "role",
              "required": false,
              "in": "query",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            {
              "name": "customerId",
              "required": false,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            },
            {
              "name": "hasEstateRequest",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 10,
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetCustomerListResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "User"
          ]
        }
      },
      "/api/v1/user/management/delete": {
        "delete": {
          "operationId": "UserController_deleteUser",
          "parameters": [
            {
              "name": "userId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "User"
          ]
        }
      },
      "/api/v1/category/create": {
        "post": {
          "operationId": "CategoryController_createCategoryController",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CreatCategoryDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/CreateEditDeleteResponseDto"
                  }
                }
              }
            }
          },
          "tags": [
            "Category"
          ]
        }
      },
      "/api/v1/category/get": {
        "get": {
          "operationId": "CategoryController_getOne",
          "parameters": [
            {
              "name": "id",
              "required": true,
              "in": "query",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          },
          "tags": [
            "Category"
          ]
        }
      },
      "/api/v1/category/getList": {
        "get": {
          "operationId": "CategoryController_list",
          "parameters": [
            {
              "name": "name",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "dealType",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "FOR_SALE",
                  "FOR_RENT",
                  "PARTICIPATION",
                  "PRE_SALE"
                ]
              }
            },
            {
              "name": "mainCategory",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "RESIDENTIAL",
                  "COMMERCIAL",
                  "INDUSTRIAL",
                  "SERVICE",
                  "VILLA"
                ]
              }
            },
            {
              "name": "isRegion",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "parentId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "default": 1,
                "type": "string"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "default": 10,
                "type": "string"
              }
            },
            {
              "name": "level",
              "required": false,
              "in": "query",
              "description": "Category Level",
              "schema": {
                "example": 1,
                "type": "string"
              }
            },
            {
              "name": "categoryId",
              "required": false,
              "in": "query",
              "description": "Parent category id for tree navigation",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/CategoryListResponseDto"
                  }
                }
              }
            }
          },
          "tags": [
            "Category"
          ]
        }
      },
      "/api/v1/category/edit": {
        "patch": {
          "operationId": "CategoryController_edit",
          "parameters": [
            {
              "name": "id",
              "required": true,
              "in": "query",
              "schema": {
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CreatCategoryDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": ""
            }
          },
          "tags": [
            "Category"
          ]
        }
      },
      "/api/v1/category/default-image": {
        "patch": {
          "operationId": "CategoryController_setDefaultImage",
          "parameters": [
            {
              "name": "id",
              "required": true,
              "in": "query",
              "schema": {
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SetCategoryDefaultImageDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": ""
            }
          },
          "tags": [
            "Category"
          ]
        }
      },
      "/api/v1/category/delete": {
        "delete": {
          "operationId": "CategoryController_delete",
          "parameters": [
            {
              "name": "id",
              "required": true,
              "in": "query",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "tags": [
            "Category"
          ]
        }
      },
      "/api/v1/public/category/list": {
        "get": {
          "operationId": "PublicCategoryController_list",
          "parameters": [
            {
              "name": "level",
              "required": false,
              "in": "query",
              "description": "0 = deal type, 1 = main category, 2 = property type, 3 = region",
              "schema": {
                "minimum": 0,
                "type": "number"
              }
            },
            {
              "name": "dealType",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "FOR_SALE",
                  "FOR_RENT",
                  "PARTICIPATION",
                  "PRE_SALE"
                ]
              }
            },
            {
              "name": "mainCategory",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "RESIDENTIAL",
                  "COMMERCIAL",
                  "INDUSTRIAL",
                  "SERVICE",
                  "VILLA"
                ]
              }
            },
            {
              "name": "parentId",
              "required": false,
              "in": "query",
              "description": "Only categories under this one.",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "isRegion",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/PublicCategoryListResponseDto"
                  }
                }
              }
            }
          },
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/public/category/regions": {
        "get": {
          "operationId": "PublicCategoryController_regions",
          "parameters": [
            {
              "name": "dealType",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "FOR_SALE",
                  "FOR_RENT",
                  "PARTICIPATION",
                  "PRE_SALE"
                ]
              }
            },
            {
              "name": "mainCategory",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "RESIDENTIAL",
                  "COMMERCIAL",
                  "INDUSTRIAL",
                  "SERVICE",
                  "VILLA"
                ]
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/PublicRegionListResponseDto"
                  }
                }
              }
            }
          },
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/public/category/region-tree": {
        "get": {
          "operationId": "PublicCategoryController_regionTree",
          "parameters": [
            {
              "name": "dealType",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "FOR_SALE",
                  "FOR_RENT",
                  "PARTICIPATION",
                  "PRE_SALE"
                ]
              }
            },
            {
              "name": "mainCategory",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "RESIDENTIAL",
                  "COMMERCIAL",
                  "INDUSTRIAL",
                  "SERVICE",
                  "VILLA"
                ]
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/PublicRegionTreeResponseDto"
                  }
                }
              }
            }
          },
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/log/getList": {
        "get": {
          "operationId": "LogController_getList",
          "parameters": [
            {
              "name": "userId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "entityId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "entityType",
              "required": false,
              "in": "query",
              "schema": {
                "$ref": "#/components/schemas/Object"
              }
            },
            {
              "name": "actiontype",
              "required": false,
              "in": "query",
              "schema": {
                "$ref": "#/components/schemas/Object"
              }
            },
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetLogListResponseDto"
                  }
                }
              }
            }
          },
          "tags": [
            "Log"
          ]
        }
      },
      "/api/v1/log/getAllLog-Note": {
        "get": {
          "operationId": "LogController_timeline",
          "parameters": [
            {
              "name": "userId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "entityId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "entityType",
              "required": false,
              "in": "query",
              "schema": {
                "$ref": "#/components/schemas/Object"
              }
            },
            {
              "name": "actiontype",
              "required": false,
              "in": "query",
              "schema": {
                "$ref": "#/components/schemas/Object"
              }
            },
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetAllLogNoteListResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Log"
          ]
        }
      },
      "/api/v1/accessRole/create": {
        "post": {
          "operationId": "AccessRoleController_create",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CreateAccessRoleDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/CreateAccessRoleResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "AccessRole"
          ]
        }
      },
      "/api/v1/accessRole/edit": {
        "patch": {
          "operationId": "AccessRoleController_edit",
          "parameters": [
            {
              "name": "accessRoleId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EditAccessRoleDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "AccessRole"
          ]
        }
      },
      "/api/v1/accessRole/getList": {
        "get": {
          "operationId": "AccessRoleController_getList",
          "parameters": [
            {
              "name": "search",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "userRole",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 50,
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetAccessRoleListResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "AccessRole"
          ]
        }
      },
      "/api/v1/accessRole/delete": {
        "delete": {
          "operationId": "AccessRoleController_delete",
          "parameters": [
            {
              "name": "accessRoleId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "AccessRole"
          ]
        }
      },
      "/api/v1/estate/create": {
        "post": {
          "operationId": "EstateController_create",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CreateEstateDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Estate"
          ]
        }
      },
      "/api/v1/estate/transferEstateAdvisor": {
        "post": {
          "operationId": "EstateController_transferEstateAdvisor",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/TransferEstateAdvisorDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Estate"
          ]
        }
      },
      "/api/v1/estate/edit": {
        "patch": {
          "operationId": "EstateController_update",
          "parameters": [
            {
              "name": "estateId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EditEstateDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Estate"
          ]
        }
      },
      "/api/v1/estate/editGrade": {
        "patch": {
          "operationId": "EstateController_editGrade",
          "parameters": [
            {
              "name": "estateId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EditEstateGradeDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Estate"
          ]
        }
      },
      "/api/v1/estate/get": {
        "get": {
          "operationId": "EstateController_getOne",
          "parameters": [
            {
              "name": "estateId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetEstateResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Estate"
          ]
        }
      },
      "/api/v1/estate/searchMeta": {
        "get": {
          "operationId": "EstateController_getSearchMeta",
          "parameters": [],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "Regions (by name, with file counts and «پرتکرار»), property types and deal types for the files search and filters.",
          "tags": [
            "Estate"
          ]
        }
      },
      "/api/v1/estate/admin/getList": {
        "get": {
          "operationId": "EstateController_getAllAdmin",
          "parameters": [
            {
              "name": "relationType",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "adviser",
                  "referral"
                ]
              }
            },
            {
              "name": "page",
              "required": true,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": true,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 10,
                "type": "number"
              }
            },
            {
              "name": "search",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "status",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "estateGrade",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "metrageMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "metrageMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "priceMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "priceMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "metragePriceMin",
              "required": false,
              "in": "query",
              "description": "Price per metre (`metragePrice`); the filter builder already applies it.",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "metragePriceMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "categoryIds",
              "required": false,
              "in": "query",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            {
              "name": "labelIds",
              "required": false,
              "in": "query",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            {
              "name": "estateCode",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "dealType",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "mainCategory",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "percentage",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "archiveStatus",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "hasFile",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "hasAdviser",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "isExchangeable",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "incompleteOnly",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "onlyMine",
              "required": false,
              "in": "query",
              "description": "Pickers (visit/meeting/task): only estates the user advises or created.\nIgnored for OWNER / SUPER_USER / MANAGE_ESTATE.",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "updatedBefore",
              "required": false,
              "in": "query",
              "schema": {
                "format": "date-time",
                "type": "string"
              }
            },
            {
              "name": "regionName",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "regionPaths",
              "required": false,
              "in": "query",
              "description": "«منطقه ۳ › ونک,سعادت‌آباد»: region paths, any branch, sub-regions included.",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            {
              "name": "typeNames",
              "required": false,
              "in": "query",
              "description": "«آپارتمان,ویلا»: property type names, any branch.",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            {
              "name": "floor",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "buildYear",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "direction",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "floorUnitCount",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "parkingCount",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "parkingCountMin",
              "required": false,
              "in": "query",
              "description": "«۳+» in the files filters: at least this many.",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "floorCount",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "roomCount",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "roomCountMin",
              "required": false,
              "in": "query",
              "description": "«۴+» in the files filters: at least this many.",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "adviserId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "referralUserId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "savedByUserId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "ownerId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "archiveReason",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "RESERVED",
                  "SOLD",
                  "RENTED",
                  "PURCHASED",
                  "CANCELLED",
                  "WAITING",
                  "ELSEWHERE"
                ]
              }
            },
            {
              "name": "prioritizePinned",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "sortBy",
              "required": false,
              "in": "query",
              "schema": {
                "default": "updatedAt",
                "type": "string",
                "enum": [
                  "createdAt",
                  "updatedAt",
                  "metrage",
                  "totalPrice",
                  "rahnPrice",
                  "ejarePrice",
                  "metragePrice",
                  "estateCode",
                  "buildYear",
                  "roomCount",
                  "viewCount",
                  "floorCount",
                  "floorUnitCount",
                  "parkingCount",
                  "percentage",
                  "title",
                  "floor"
                ]
              }
            },
            {
              "name": "sortOrder",
              "required": false,
              "in": "query",
              "schema": {
                "default": "desc",
                "type": "string",
                "enum": [
                  "asc",
                  "desc"
                ]
              }
            },
            {
              "name": "customFilters",
              "required": false,
              "in": "query",
              "description": "JSON-encoded array of TCustomFilterInput — parsed/validated in the use-case, never trusted here.",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetEstateListResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Estate"
          ]
        }
      },
      "/api/v1/estate/getList": {
        "get": {
          "operationId": "EstateController_getAll",
          "parameters": [
            {
              "name": "relationType",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "adviser",
                  "referral"
                ]
              }
            },
            {
              "name": "page",
              "required": true,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": true,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 10,
                "type": "number"
              }
            },
            {
              "name": "search",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "status",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "estateGrade",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "metrageMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "metrageMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "priceMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "priceMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "metragePriceMin",
              "required": false,
              "in": "query",
              "description": "Price per metre (`metragePrice`); the filter builder already applies it.",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "metragePriceMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "categoryIds",
              "required": false,
              "in": "query",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            {
              "name": "labelIds",
              "required": false,
              "in": "query",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            {
              "name": "estateCode",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "dealType",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "mainCategory",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "percentage",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "archiveStatus",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "hasFile",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "hasAdviser",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "isExchangeable",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "incompleteOnly",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "onlyMine",
              "required": false,
              "in": "query",
              "description": "Pickers (visit/meeting/task): only estates the user advises or created.\nIgnored for OWNER / SUPER_USER / MANAGE_ESTATE.",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "updatedBefore",
              "required": false,
              "in": "query",
              "schema": {
                "format": "date-time",
                "type": "string"
              }
            },
            {
              "name": "regionName",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "regionPaths",
              "required": false,
              "in": "query",
              "description": "«منطقه ۳ › ونک,سعادت‌آباد»: region paths, any branch, sub-regions included.",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            {
              "name": "typeNames",
              "required": false,
              "in": "query",
              "description": "«آپارتمان,ویلا»: property type names, any branch.",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            {
              "name": "floor",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "buildYear",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "direction",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "floorUnitCount",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "parkingCount",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "parkingCountMin",
              "required": false,
              "in": "query",
              "description": "«۳+» in the files filters: at least this many.",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "floorCount",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "roomCount",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "roomCountMin",
              "required": false,
              "in": "query",
              "description": "«۴+» in the files filters: at least this many.",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "adviserId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "referralUserId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "savedByUserId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "ownerId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "archiveReason",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "RESERVED",
                  "SOLD",
                  "RENTED",
                  "PURCHASED",
                  "CANCELLED",
                  "WAITING",
                  "ELSEWHERE"
                ]
              }
            },
            {
              "name": "prioritizePinned",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "sortBy",
              "required": false,
              "in": "query",
              "schema": {
                "default": "updatedAt",
                "type": "string",
                "enum": [
                  "createdAt",
                  "updatedAt",
                  "metrage",
                  "totalPrice",
                  "rahnPrice",
                  "ejarePrice",
                  "metragePrice",
                  "estateCode",
                  "buildYear",
                  "roomCount",
                  "viewCount",
                  "floorCount",
                  "floorUnitCount",
                  "parkingCount",
                  "percentage",
                  "title",
                  "floor"
                ]
              }
            },
            {
              "name": "sortOrder",
              "required": false,
              "in": "query",
              "schema": {
                "default": "desc",
                "type": "string",
                "enum": [
                  "asc",
                  "desc"
                ]
              }
            },
            {
              "name": "customFilters",
              "required": false,
              "in": "query",
              "description": "JSON-encoded array of TCustomFilterInput — parsed/validated in the use-case, never trusted here.",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetEstateListResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Estate"
          ]
        }
      },
      "/api/v1/estate/getSavedEstatesList": {
        "get": {
          "operationId": "EstateController_getSavedEstates",
          "parameters": [
            {
              "name": "relationType",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "adviser",
                  "referral"
                ]
              }
            },
            {
              "name": "page",
              "required": true,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": true,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 10,
                "type": "number"
              }
            },
            {
              "name": "search",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "status",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "estateGrade",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "metrageMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "metrageMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "priceMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "priceMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "metragePriceMin",
              "required": false,
              "in": "query",
              "description": "Price per metre (`metragePrice`); the filter builder already applies it.",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "metragePriceMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "categoryIds",
              "required": false,
              "in": "query",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            {
              "name": "labelIds",
              "required": false,
              "in": "query",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            {
              "name": "estateCode",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "dealType",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "mainCategory",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "percentage",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "archiveStatus",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "hasFile",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "hasAdviser",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "isExchangeable",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "incompleteOnly",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "onlyMine",
              "required": false,
              "in": "query",
              "description": "Pickers (visit/meeting/task): only estates the user advises or created.\nIgnored for OWNER / SUPER_USER / MANAGE_ESTATE.",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "updatedBefore",
              "required": false,
              "in": "query",
              "schema": {
                "format": "date-time",
                "type": "string"
              }
            },
            {
              "name": "regionName",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "regionPaths",
              "required": false,
              "in": "query",
              "description": "«منطقه ۳ › ونک,سعادت‌آباد»: region paths, any branch, sub-regions included.",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            {
              "name": "typeNames",
              "required": false,
              "in": "query",
              "description": "«آپارتمان,ویلا»: property type names, any branch.",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            {
              "name": "floor",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "buildYear",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "direction",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "floorUnitCount",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "parkingCount",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "parkingCountMin",
              "required": false,
              "in": "query",
              "description": "«۳+» in the files filters: at least this many.",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "floorCount",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "roomCount",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "roomCountMin",
              "required": false,
              "in": "query",
              "description": "«۴+» in the files filters: at least this many.",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "adviserId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "referralUserId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "savedByUserId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "ownerId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "archiveReason",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "RESERVED",
                  "SOLD",
                  "RENTED",
                  "PURCHASED",
                  "CANCELLED",
                  "WAITING",
                  "ELSEWHERE"
                ]
              }
            },
            {
              "name": "prioritizePinned",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "sortBy",
              "required": false,
              "in": "query",
              "schema": {
                "default": "updatedAt",
                "type": "string",
                "enum": [
                  "createdAt",
                  "updatedAt",
                  "metrage",
                  "totalPrice",
                  "rahnPrice",
                  "ejarePrice",
                  "metragePrice",
                  "estateCode",
                  "buildYear",
                  "roomCount",
                  "viewCount",
                  "floorCount",
                  "floorUnitCount",
                  "parkingCount",
                  "percentage",
                  "title",
                  "floor"
                ]
              }
            },
            {
              "name": "sortOrder",
              "required": false,
              "in": "query",
              "schema": {
                "default": "desc",
                "type": "string",
                "enum": [
                  "asc",
                  "desc"
                ]
              }
            },
            {
              "name": "customFilters",
              "required": false,
              "in": "query",
              "description": "JSON-encoded array of TCustomFilterInput — parsed/validated in the use-case, never trusted here.",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetEstateListResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Estate"
          ]
        }
      },
      "/api/v1/estate/SaveEstate": {
        "post": {
          "operationId": "EstateController_savedEstate",
          "parameters": [
            {
              "name": "estateId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/SaveEstateResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Estate"
          ]
        }
      },
      "/api/v1/estate/editStatus": {
        "patch": {
          "operationId": "EstateController_toggleStatus",
          "parameters": [
            {
              "name": "estateId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ToggleEstateStatusDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Estate"
          ]
        }
      },
      "/api/v1/estate/editArchiveStatus": {
        "patch": {
          "operationId": "EstateController_changeArchiveStatus",
          "parameters": [
            {
              "name": "estateId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ChangeEstateArchiveStatusDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Estate"
          ]
        }
      },
      "/api/v1/estate/suspended": {
        "get": {
          "operationId": "EstateController_getSuspended",
          "parameters": [
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 10,
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Estate"
          ]
        }
      },
      "/api/v1/estate/{id}/pin": {
        "patch": {
          "operationId": "EstateController_pin",
          "parameters": [
            {
              "name": "id",
              "required": true,
              "in": "path",
              "schema": {
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EstatePinDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Estate"
          ]
        }
      },
      "/api/v1/estate/{id}/claim": {
        "post": {
          "operationId": "EstateController_claim",
          "parameters": [
            {
              "name": "id",
              "required": true,
              "in": "path",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Estate"
          ]
        }
      },
      "/api/v1/public/estate/search": {
        "get": {
          "operationId": "PublicEstateController_search",
          "parameters": [
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "maximum": 50,
                "default": 12,
                "type": "number"
              }
            },
            {
              "name": "search",
              "required": false,
              "in": "query",
              "description": "Title, description, approximate address, category / region names, or a file code (#123).",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "dealType",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "FOR_SALE",
                  "FOR_RENT",
                  "PARTICIPATION",
                  "PRE_SALE"
                ]
              }
            },
            {
              "name": "mainCategory",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "RESIDENTIAL",
                  "COMMERCIAL",
                  "INDUSTRIAL",
                  "SERVICE",
                  "VILLA"
                ]
              }
            },
            {
              "name": "categoryIds",
              "required": false,
              "in": "query",
              "description": "Comma-separated category ids; their sub-categories are included.",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            {
              "name": "regions",
              "required": false,
              "in": "query",
              "description": "Comma-separated region (neighborhood) names.",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            {
              "name": "priceMin",
              "required": false,
              "in": "query",
              "description": "Total price",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "priceMax",
              "required": false,
              "in": "query",
              "description": "Total price",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "rahnPriceMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "rahnPriceMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "ejarePriceMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "ejarePriceMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "metragePriceMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "metragePriceMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "metrageMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "metrageMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "roomCountMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "buildYearMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "buildYearMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "floorMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "floorMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "parkingCountMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "direction",
              "required": false,
              "in": "query",
              "description": "Comma-separated; matches any.",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "hasFile",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "isExchangeable",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "advisorCode",
              "required": false,
              "in": "query",
              "description": "One advisor's files: their short code (the site's /a/{code} page).",
              "schema": {
                "minimum": 1,
                "type": "number"
              }
            },
            {
              "name": "customFilters",
              "required": false,
              "in": "query",
              "description": "JSON array of { propertyId, min?, max?, from?, to?, value?, values? } — matched against public custom fields only.",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prioritizePinned",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "sortBy",
              "required": false,
              "in": "query",
              "schema": {
                "default": "createdAt",
                "type": "string",
                "enum": [
                  "createdAt",
                  "updatedAt",
                  "totalPrice",
                  "rahnPrice",
                  "ejarePrice",
                  "metrage",
                  "metragePrice",
                  "buildYear",
                  "roomCount",
                  "estateCode"
                ]
              }
            },
            {
              "name": "sortOrder",
              "required": false,
              "in": "query",
              "schema": {
                "default": "desc",
                "type": "string",
                "enum": [
                  "asc",
                  "desc"
                ]
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/PublicEstateListResponseDto"
                  }
                }
              }
            }
          },
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/public/estate/recent": {
        "get": {
          "operationId": "PublicEstateController_recent",
          "parameters": [
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "maximum": 24,
                "default": 8,
                "type": "number"
              }
            },
            {
              "name": "dealType",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "FOR_SALE",
                  "FOR_RENT",
                  "PARTICIPATION",
                  "PRE_SALE"
                ]
              }
            },
            {
              "name": "mainCategory",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "RESIDENTIAL",
                  "COMMERCIAL",
                  "INDUSTRIAL",
                  "SERVICE",
                  "VILLA"
                ]
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/PublicEstatesResponseDto"
                  }
                }
              }
            }
          },
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/public/estate/{id}": {
        "get": {
          "operationId": "PublicEstateController_getOne",
          "parameters": [
            {
              "name": "id",
              "required": true,
              "in": "path",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/PublicEstateResponseDto"
                  }
                }
              }
            }
          },
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/public/estate/{id}/similar": {
        "get": {
          "operationId": "PublicEstateController_similar",
          "parameters": [
            {
              "name": "id",
              "required": true,
              "in": "path",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "maximum": 24,
                "default": 4,
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/PublicEstatesResponseDto"
                  }
                }
              }
            }
          },
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/property/create": {
        "post": {
          "operationId": "PropertyController_create",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CreatePropertyDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Property"
          ]
        }
      },
      "/api/v1/property/edit": {
        "patch": {
          "operationId": "PropertyController_update",
          "parameters": [
            {
              "name": "propertyId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EditPropertyDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Property"
          ]
        }
      },
      "/api/v1/property/getList": {
        "get": {
          "operationId": "PropertyController_getAll",
          "parameters": [
            {
              "name": "type",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "STRING",
                  "TEXT",
                  "NUMBER",
                  "BOOLEAN",
                  "DATE",
                  "SELECT",
                  "MULTI_SELECT"
                ]
              }
            },
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 10,
                "type": "number"
              }
            },
            {
              "name": "search",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "categoryIds",
              "required": false,
              "in": "query",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            {
              "name": "isDefault",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "isFilterable",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetPropertyListResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Property"
          ]
        }
      },
      "/api/v1/property/get": {
        "get": {
          "operationId": "PropertyController_get",
          "parameters": [
            {
              "name": "propertyId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetPropertyResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Property"
          ]
        }
      },
      "/api/v1/property/delete": {
        "delete": {
          "operationId": "PropertyController_delete",
          "parameters": [
            {
              "name": "propertyId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Property"
          ]
        }
      },
      "/api/v1/property/createGroup": {
        "post": {
          "operationId": "PropertyController_createGroup",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CreatePropertyGroupDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Property"
          ]
        }
      },
      "/api/v1/property/editGroup": {
        "patch": {
          "operationId": "PropertyController_editGroup",
          "parameters": [
            {
              "name": "groupId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EditPropertyGroupDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Property"
          ]
        }
      },
      "/api/v1/property/getGroup": {
        "get": {
          "operationId": "PropertyController_getGroup",
          "parameters": [
            {
              "name": "groupId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetPropertyGroupResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Property"
          ]
        }
      },
      "/api/v1/property/getGroupList": {
        "get": {
          "operationId": "PropertyController_getGroupList",
          "parameters": [
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "search",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetPropertyGroupListResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Property"
          ]
        }
      },
      "/api/v1/property/deleteGroup": {
        "delete": {
          "operationId": "PropertyController_deleteGroup",
          "parameters": [
            {
              "name": "groupId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Property"
          ]
        }
      },
      "/api/v1/public/property/filterable": {
        "get": {
          "operationId": "PublicPropertyController_filterable",
          "parameters": [
            {
              "name": "categoryIds",
              "required": false,
              "in": "query",
              "description": "Comma-separated category ids; only properties used in these categories.",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/PublicFilterablePropertyListResponseDto"
                  }
                }
              }
            }
          },
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/template/create": {
        "post": {
          "operationId": "TemplateController_create",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CreateTemplateDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Template"
          ]
        }
      },
      "/api/v1/template/edit": {
        "patch": {
          "operationId": "TemplateController_update",
          "parameters": [
            {
              "name": "templateId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EditTemplateDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Template"
          ]
        }
      },
      "/api/v1/template/get": {
        "get": {
          "operationId": "TemplateController_getTemplate",
          "parameters": [
            {
              "name": "categoryId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetTemplateResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Template"
          ]
        }
      },
      "/api/v1/template/starter": {
        "post": {
          "operationId": "TemplateController_starter",
          "parameters": [
            {
              "name": "categoryId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "The ready-made template for a «نوع ملک», not saved (missing fields are made).",
          "tags": [
            "Template"
          ]
        }
      },
      "/api/v1/template/list": {
        "get": {
          "operationId": "TemplateController_list",
          "parameters": [],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "Every saved template, for «کپی از نوع دیگر».",
          "tags": [
            "Template"
          ]
        }
      },
      "/api/v1/note/create": {
        "post": {
          "operationId": "NoteController_create",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CreateNoteDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/CreateNoteResponseDto"
                  }
                }
              }
            }
          },
          "tags": [
            "Note"
          ]
        }
      },
      "/api/v1/note/edit": {
        "put": {
          "operationId": "NoteController_edit",
          "parameters": [
            {
              "name": "id",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EditNoteDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": ""
            }
          },
          "tags": [
            "Note"
          ]
        }
      },
      "/api/v1/note/getList": {
        "get": {
          "operationId": "NoteController_list",
          "parameters": [
            {
              "name": "entityType",
              "required": false,
              "in": "query",
              "schema": {
                "$ref": "#/components/schemas/Object"
              }
            },
            {
              "name": "entityId",
              "required": false,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            },
            {
              "name": "userId",
              "required": false,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            },
            {
              "name": "logId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "parentNoteId",
              "required": false,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            },
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "hashtags",
              "required": false,
              "in": "query",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            }
          ],
          "responses": {
            "200": {
              "description": "لیست یادداشت ها با موفقیت دریافت شد"
            }
          },
          "tags": [
            "Note"
          ]
        }
      },
      "/api/v1/note/delete": {
        "delete": {
          "operationId": "NoteController_delete",
          "parameters": [
            {
              "name": "id",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "tags": [
            "Note"
          ]
        }
      },
      "/api/v1/hashtag/create": {
        "post": {
          "operationId": "HashtagController_create",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CreateHashtagDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": "هشتگ‌ها با موفقیت ایجاد یا به کاربر متصل شدند."
            },
            "401": {
              "description": "دسترسی نامعتبر است"
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "hashtag"
          ]
        }
      },
      "/api/v1/hashtag/getList": {
        "get": {
          "operationId": "HashtagController_getList",
          "parameters": [
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "example": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 10,
                "example": 10,
                "type": "number"
              }
            },
            {
              "name": "search",
              "required": false,
              "in": "query",
              "schema": {
                "example": "nest",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetHashtagsResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "hashtag"
          ]
        }
      },
      "/api/v1/hashtag/delete": {
        "delete": {
          "operationId": "HashtagController_delete",
          "parameters": [
            {
              "name": "id",
              "required": true,
              "in": "query",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "هشتگ با موفقیت حذف شد."
            },
            "401": {
              "description": "دسترسی نامعتبر است"
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "hashtag"
          ]
        }
      },
      "/api/v1/hashtag/edit": {
        "patch": {
          "operationId": "HashtagController_update",
          "parameters": [
            {
              "name": "id",
              "required": true,
              "in": "query",
              "schema": {
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EditHashtagDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/EditHashtagResponseDto"
                  }
                }
              }
            },
            "401": {
              "description": "دسترسی نامعتبر است"
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "hashtag"
          ]
        }
      },
      "/api/v1/notifications": {
        "get": {
          "operationId": "NotificationController_getList",
          "parameters": [
            {
              "name": "page",
              "required": true,
              "in": "query",
              "schema": {
                "minimum": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": true,
              "in": "query",
              "schema": {
                "minimum": 1,
                "type": "number"
              }
            },
            {
              "name": "read",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/getNotificationListResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Notification"
          ]
        }
      },
      "/api/v1/notifications/count": {
        "get": {
          "operationId": "NotificationController_count",
          "parameters": [
            {
              "name": "read",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/getNotificationCountResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Notification"
          ]
        }
      },
      "/api/v1/notifications/read-status": {
        "patch": {
          "operationId": "NotificationController_updateReadStatus",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/UpdateNotificationStatusDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Notification"
          ]
        }
      },
      "/api/v1/notifications/push/config": {
        "get": {
          "operationId": "NotificationController_pushConfig",
          "parameters": [],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "Whether push is set up on this server, and its public key for the browser.",
          "tags": [
            "Notification"
          ]
        }
      },
      "/api/v1/notifications/push/status": {
        "get": {
          "operationId": "NotificationController_pushStatus",
          "parameters": [
            {
              "name": "endpoint",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "Is this very device already switched on for this person?",
          "tags": [
            "Notification"
          ]
        }
      },
      "/api/v1/notifications/push/subscribe": {
        "post": {
          "operationId": "NotificationController_pushSubscribe",
          "parameters": [],
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Notification"
          ]
        },
        "delete": {
          "operationId": "NotificationController_pushUnsubscribe",
          "parameters": [
            {
              "name": "endpoint",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Notification"
          ]
        }
      },
      "/api/v1/label/create": {
        "post": {
          "operationId": "LabelController_create",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CreateLabelDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/CreateLabelResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Label"
          ]
        }
      },
      "/api/v1/label/edit": {
        "patch": {
          "operationId": "LabelController_edit",
          "parameters": [
            {
              "name": "labelId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EditLabelDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Label"
          ]
        }
      },
      "/api/v1/label/get": {
        "get": {
          "operationId": "LabelController_get",
          "parameters": [
            {
              "name": "labelId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetLabelResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Label"
          ]
        }
      },
      "/api/v1/label/getList": {
        "get": {
          "operationId": "LabelController_getList",
          "parameters": [
            {
              "name": "title",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetLabelListResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Label"
          ]
        }
      },
      "/api/v1/label/delete": {
        "delete": {
          "operationId": "LabelController_delete",
          "parameters": [
            {
              "name": "labelId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Label"
          ]
        }
      },
      "/api/v1/bucket/upload": {
        "post": {
          "operationId": "FileController_upload",
          "parameters": [
            {
              "name": "withWatermark",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            }
          ],
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "File"
          ]
        }
      },
      "/api/v1/bucket/uploadChunk": {
        "post": {
          "operationId": "FileController_uploadChunk",
          "parameters": [
            {
              "name": "chunkIndex",
              "required": true,
              "in": "query",
              "description": "اندیس چانک ارسالی (شروع از 0)",
              "schema": {
                "minimum": 0,
                "type": "number"
              }
            },
            {
              "name": "totalChunks",
              "required": true,
              "in": "query",
              "description": "تعداد کل چانک‌های فایل",
              "schema": {
                "minimum": 1,
                "type": "number"
              }
            },
            {
              "name": "chunkSize",
              "required": true,
              "in": "query",
              "description": "سایز دقیق چانک به بایت",
              "schema": {
                "minimum": 1,
                "type": "number"
              }
            },
            {
              "name": "uploadId",
              "required": false,
              "in": "query",
              "description": "شناسه آپلود (برای چانک‌های دوم به بعد الزامی است)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "key",
              "required": false,
              "in": "query",
              "description": "کلید (برای چانک‌های دوم به بعد الزامی است)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "fileName",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "mimeType",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "withWatermark",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/UploadChunkResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "File"
          ]
        }
      },
      "/api/v1/bucket/processing/{jobId}": {
        "get": {
          "operationId": "FileController_getProcessingStatus",
          "parameters": [
            {
              "name": "jobId",
              "required": true,
              "in": "path",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "File"
          ]
        }
      },
      "/api/v1/sms/sendOTP": {
        "post": {
          "operationId": "SmsController_sendOtp",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SendOTPDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/SendOtpResponseDto"
                  }
                }
              }
            }
          },
          "tags": [
            "Sms"
          ]
        }
      },
      "/api/v1/sms/sendDirectMessage": {
        "post": {
          "operationId": "SmsController_sendDirectMessage",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SendDirectMessageDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/SendDirectMessageResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Sms"
          ]
        }
      },
      "/api/v1/clientEstateRequest/create": {
        "post": {
          "operationId": "ClientEstateRequestController_create",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CreateClientEstateRequestDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "ClientEstateRequest"
          ]
        }
      },
      "/api/v1/clientEstateRequest/edit": {
        "patch": {
          "operationId": "ClientEstateRequestController_edit",
          "parameters": [
            {
              "name": "requestId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EditClientEstateRequestDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "ClientEstateRequest"
          ]
        }
      },
      "/api/v1/clientEstateRequest/get": {
        "get": {
          "operationId": "ClientEstateRequestController_get",
          "parameters": [
            {
              "name": "requestId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetClientEstateRequestResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "ClientEstateRequest"
          ]
        }
      },
      "/api/v1/clientEstateRequest/getList": {
        "get": {
          "operationId": "ClientEstateRequestController_getList",
          "parameters": [
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 10,
                "type": "number"
              }
            },
            {
              "name": "search",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "categoryIds",
              "required": false,
              "in": "query",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            {
              "name": "dealType",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "FOR_SALE",
                  "FOR_RENT",
                  "PARTICIPATION",
                  "PRE_SALE"
                ]
              }
            },
            {
              "name": "mainCategory",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "RESIDENTIAL",
                  "COMMERCIAL",
                  "INDUSTRIAL",
                  "SERVICE",
                  "VILLA"
                ]
              }
            },
            {
              "name": "archiveStatus",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetClientEstateRequestListResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "ClientEstateRequest"
          ]
        }
      },
      "/api/v1/clientEstateRequest/admin/getList": {
        "get": {
          "operationId": "ClientEstateRequestController_getAdminList",
          "parameters": [
            {
              "name": "userId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "hasAdvisor",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 10,
                "type": "number"
              }
            },
            {
              "name": "search",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "categoryIds",
              "required": false,
              "in": "query",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            {
              "name": "dealType",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "FOR_SALE",
                  "FOR_RENT",
                  "PARTICIPATION",
                  "PRE_SALE"
                ]
              }
            },
            {
              "name": "mainCategory",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "RESIDENTIAL",
                  "COMMERCIAL",
                  "INDUSTRIAL",
                  "SERVICE",
                  "VILLA"
                ]
              }
            },
            {
              "name": "labelIds",
              "required": false,
              "in": "query",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            {
              "name": "archiveStatus",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "archiveReason",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "RESERVED",
                  "SOLD",
                  "RENTED",
                  "PURCHASED",
                  "CANCELLED",
                  "WAITING",
                  "ELSEWHERE"
                ]
              }
            },
            {
              "name": "creatorId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "metrageMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "metrageMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "totalPriceMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "totalPriceMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "rahnPriceMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "rahnPriceMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "ejarePriceMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "ejarePriceMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "metragePriceMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "metragePriceMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "floorMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "floorMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "buildYearMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "buildYearMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "roomCount",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "floorCount",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "floorUnitCount",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "direction",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "paymentMetod",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "budgetDetail",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "paymentDetail",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "marketEntryAtFrom",
              "required": false,
              "in": "query",
              "schema": {
                "format": "date-time",
                "type": "string"
              }
            },
            {
              "name": "marketEntryAtTo",
              "required": false,
              "in": "query",
              "schema": {
                "format": "date-time",
                "type": "string"
              }
            },
            {
              "name": "createdAtFrom",
              "required": false,
              "in": "query",
              "schema": {
                "format": "date-time",
                "type": "string"
              }
            },
            {
              "name": "createdAtTo",
              "required": false,
              "in": "query",
              "schema": {
                "format": "date-time",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetAdminClientEstateRequestListResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "ClientEstateRequest"
          ]
        }
      },
      "/api/v1/clientEstateRequest/editArchiveStatus": {
        "patch": {
          "operationId": "ClientEstateRequestController_changeArchiveStatus",
          "parameters": [
            {
              "name": "requestId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ChangeClientEstateRequestArchiveStatusDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "ClientEstateRequest"
          ]
        }
      },
      "/api/v1/clientEstateRequest/customerSummary": {
        "get": {
          "operationId": "ClientEstateRequestController_getCustomerSummary",
          "parameters": [
            {
              "name": "userId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "A customer's requests in a few words, for whoever finds or picks them.",
          "tags": [
            "ClientEstateRequest"
          ]
        }
      },
      "/api/v1/clientEstateRequest/atRisk": {
        "get": {
          "operationId": "ClientEstateRequestController_getAtRisk",
          "parameters": [],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "The caller's requests that will be suspended within the warning window.",
          "tags": [
            "ClientEstateRequest"
          ]
        }
      },
      "/api/v1/clientEstateRequest/pending": {
        "get": {
          "operationId": "ClientEstateRequestController_getPending",
          "parameters": [
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 10,
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetPendingClientEstateRequestListResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "ClientEstateRequest"
          ]
        }
      },
      "/api/v1/clientEstateRequest/{id}/claim": {
        "post": {
          "operationId": "ClientEstateRequestController_claim",
          "parameters": [
            {
              "name": "id",
              "required": true,
              "in": "path",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/MessageResponse"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "ClientEstateRequest"
          ]
        }
      },
      "/api/v1/task/create": {
        "post": {
          "operationId": "TaskController_create",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CreateTaskDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Task"
          ]
        }
      },
      "/api/v1/task/edit": {
        "patch": {
          "operationId": "TaskController_edit",
          "parameters": [
            {
              "name": "taskId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EditTaskDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Task"
          ]
        }
      },
      "/api/v1/task/get": {
        "get": {
          "operationId": "TaskController_get",
          "parameters": [
            {
              "name": "taskId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Task"
          ]
        }
      },
      "/api/v1/task/getList": {
        "get": {
          "operationId": "TaskController_getList",
          "parameters": [
            {
              "name": "title",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "status",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "PENDING",
                  "IN_PROGRESS",
                  "DONE",
                  "CANCELED"
                ]
              }
            },
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 10,
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Task"
          ]
        }
      },
      "/api/v1/task/delete": {
        "delete": {
          "operationId": "TaskController_delete",
          "parameters": [
            {
              "name": "taskId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Task"
          ]
        }
      },
      "/api/v1/visit/create": {
        "post": {
          "operationId": "VisitController_create",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CreateVisitDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": "بازدید با موفقیت ایجاد شد."
            },
            "400": {
              "description": "اطلاعات ورودی نامعتبر است."
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "visit"
          ]
        }
      },
      "/api/v1/visit/edit": {
        "patch": {
          "operationId": "VisitController_edit",
          "parameters": [
            {
              "name": "visitId",
              "required": true,
              "in": "query",
              "schema": {
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EditVisitDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "بازدید با موفقیت ویرایش شد."
            },
            "400": {
              "description": "اطلاعات ورودی نامعتبر است."
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "visit"
          ]
        }
      },
      "/api/v1/visit/delete": {
        "delete": {
          "operationId": "VisitController_delete",
          "parameters": [
            {
              "name": "id",
              "required": true,
              "in": "query",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "بازدید با موفقیت حذف شد."
            },
            "400": {
              "description": "اطلاعات ورودی نامعتبر است."
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "visit"
          ]
        }
      },
      "/api/v1/visit/get": {
        "get": {
          "operationId": "VisitController_get",
          "parameters": [
            {
              "name": "id",
              "required": true,
              "in": "query",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "اطلاعات بازدید دریافت شد.",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetVisitResponseDto"
                  }
                }
              }
            },
            "400": {
              "description": "اطلاعات ورودی نامعتبر است."
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "visit"
          ]
        }
      },
      "/api/v1/visit/getList": {
        "get": {
          "operationId": "VisitController_getList",
          "parameters": [
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "default": 10,
                "type": "number"
              }
            },
            {
              "name": "title",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "customerId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "estateId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "visitResult",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "PENDING",
                  "LIKE",
                  "DISLIKE",
                  "CANCELED",
                  "CONSIDERING",
                  "NOT_CHOSEN"
                ]
              }
            },
            {
              "name": "isActive",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "لیست بازدید ها دریافت شد.",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetVisitListResponseDto"
                  }
                }
              }
            },
            "401": {
              "description": "دسترسی نامعتبر است"
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "visit"
          ]
        }
      },
      "/api/v1/lead/open": {
        "post": {
          "operationId": "LeadController_open",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/OpenLeadDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "«سرنخ» on the buyers board (idea 61): by the advisor, or given by a manager.",
          "tags": [
            "lead"
          ]
        }
      },
      "/api/v1/lead/assign": {
        "patch": {
          "operationId": "LeadController_assign",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/AssignLeadDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "lead"
          ]
        }
      },
      "/api/v1/lead/note": {
        "patch": {
          "operationId": "LeadController_editNote",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EditLeadNoteDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "lead"
          ]
        }
      },
      "/api/v1/lead/reject": {
        "patch": {
          "operationId": "LeadController_reject",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/RejectLeadDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "lead"
          ]
        }
      },
      "/api/v1/lead/rejected": {
        "get": {
          "operationId": "LeadController_rejected",
          "parameters": [
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "description": "An advisor id, or nothing for everyone.",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "maximum": 100,
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "lead"
          ]
        }
      },
      "/api/v1/lead/create": {
        "post": {
          "operationId": "LeadController_create",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CreateLeadDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "lead"
          ]
        }
      },
      "/api/v1/lead/edit": {
        "patch": {
          "operationId": "LeadController_edit",
          "parameters": [
            {
              "name": "leadId",
              "required": true,
              "in": "query",
              "schema": {
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EditLeadDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "lead"
          ]
        }
      },
      "/api/v1/lead/editArchiveStatus": {
        "patch": {
          "operationId": "LeadController_editArchiveStatus",
          "parameters": [
            {
              "name": "leadId",
              "required": true,
              "in": "query",
              "schema": {
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ChangeLeadArchiveStatusDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "lead"
          ]
        }
      },
      "/api/v1/lead/resolveMeeting": {
        "patch": {
          "operationId": "LeadController_resolveMeeting",
          "parameters": [
            {
              "name": "leadId",
              "required": true,
              "in": "query",
              "schema": {
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ResolveLeadMeetingDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "type": "object"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "lead"
          ]
        }
      },
      "/api/v1/lead/get": {
        "get": {
          "operationId": "LeadController_get",
          "parameters": [
            {
              "name": "id",
              "required": true,
              "in": "query",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "lead"
          ]
        }
      },
      "/api/v1/lead/getList": {
        "get": {
          "operationId": "LeadController_getList",
          "parameters": [
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "default": 10,
                "type": "number"
              }
            },
            {
              "name": "stage",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "LEAD",
                  "NEEDS_ASSESSMENT",
                  "VISIT",
                  "MEETING",
                  "DECISION"
                ]
              }
            },
            {
              "name": "includeArchived",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "isArchive",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "customerId",
              "required": false,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            },
            {
              "name": "estateId",
              "required": false,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            },
            {
              "name": "clientEstateRequestId",
              "required": false,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            },
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            },
            {
              "name": "search",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "updatedBefore",
              "required": false,
              "in": "query",
              "schema": {
                "format": "date-time",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetLeadListResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "lead"
          ]
        }
      },
      "/api/v1/meeting/room/create": {
        "post": {
          "operationId": "MeetingController_createRoom",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CreateRoomDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "meeting"
          ]
        }
      },
      "/api/v1/meeting/room/edit": {
        "patch": {
          "operationId": "MeetingController_editRoom",
          "parameters": [
            {
              "name": "roomId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EditRoomDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "meeting"
          ]
        }
      },
      "/api/v1/meeting/room/get": {
        "get": {
          "operationId": "MeetingController_getRoom",
          "parameters": [
            {
              "name": "roomId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "meeting"
          ]
        }
      },
      "/api/v1/meeting/room/getList": {
        "get": {
          "operationId": "MeetingController_getRoomList",
          "parameters": [
            {
              "name": "name",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "isActive",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 100,
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "meeting"
          ]
        }
      },
      "/api/v1/meeting/room/delete": {
        "delete": {
          "operationId": "MeetingController_deleteRoom",
          "parameters": [
            {
              "name": "roomId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "meeting"
          ]
        }
      },
      "/api/v1/meeting/room/schedule": {
        "get": {
          "operationId": "MeetingController_getRoomSchedule",
          "parameters": [
            {
              "name": "roomId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            },
            {
              "name": "date",
              "required": true,
              "in": "query",
              "description": "روز تقویمی تهران",
              "schema": {
                "pattern": "^\\d{4}-\\d{2}-\\d{2}$",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "meeting"
          ]
        }
      },
      "/api/v1/meeting/create": {
        "post": {
          "operationId": "MeetingController_create",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CreateMeetingDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "meeting"
          ]
        }
      },
      "/api/v1/meeting/review": {
        "patch": {
          "operationId": "MeetingController_review",
          "parameters": [
            {
              "name": "meetingId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ReviewMeetingDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "meeting"
          ]
        }
      },
      "/api/v1/meeting/recordOutcome": {
        "patch": {
          "operationId": "MeetingController_recordOutcome",
          "parameters": [
            {
              "name": "meetingId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/RecordMeetingOutcomeDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "meeting"
          ]
        }
      },
      "/api/v1/meeting/cancel": {
        "patch": {
          "operationId": "MeetingController_cancel",
          "parameters": [
            {
              "name": "meetingId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "meeting"
          ]
        }
      },
      "/api/v1/meeting/reschedule": {
        "patch": {
          "operationId": "MeetingController_reschedule",
          "parameters": [
            {
              "name": "meetingId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/RescheduleMeetingDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "meeting"
          ]
        }
      },
      "/api/v1/meeting/get": {
        "get": {
          "operationId": "MeetingController_get",
          "parameters": [
            {
              "name": "meetingId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "meeting"
          ]
        }
      },
      "/api/v1/collab/inbox": {
        "get": {
          "operationId": "CollabController_inbox",
          "parameters": [],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "collab"
          ]
        }
      },
      "/api/v1/collab/mine": {
        "get": {
          "operationId": "CollabController_mine",
          "parameters": [],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "collab"
          ]
        }
      },
      "/api/v1/collab/list": {
        "get": {
          "operationId": "CollabController_list",
          "parameters": [
            {
              "name": "requestId",
              "required": false,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            },
            {
              "name": "estateId",
              "required": false,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "collab"
          ]
        }
      },
      "/api/v1/collab/visits": {
        "get": {
          "operationId": "CollabController_visits",
          "parameters": [
            {
              "name": "requestId",
              "required": false,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            },
            {
              "name": "estateId",
              "required": false,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "collab"
          ]
        }
      },
      "/api/v1/collab/invite": {
        "post": {
          "operationId": "CollabController_invite",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CollabInviteDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "collab"
          ]
        }
      },
      "/api/v1/collab/answer": {
        "post": {
          "operationId": "CollabController_answer",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CollabAnswerDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "collab"
          ]
        }
      },
      "/api/v1/collab/cancel": {
        "post": {
          "operationId": "CollabController_cancel",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CollabIdDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "collab"
          ]
        }
      },
      "/api/v1/collab/visit/answer": {
        "post": {
          "operationId": "CollabController_answerVisit",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/VisitCoordinationAnswerDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "collab"
          ]
        }
      },
      "/api/v1/collab/visit/acceptTime": {
        "post": {
          "operationId": "CollabController_acceptTime",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/VisitIdDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "collab"
          ]
        }
      },
      "/api/v1/crm/agendaOrder": {
        "get": {
          "operationId": "CrmController_getAgendaOrder",
          "parameters": [
            {
              "name": "day",
              "required": true,
              "in": "query",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "«فهرست امروز» (idea 43): the user's own order of one day's activities.",
          "tags": [
            "Crm"
          ]
        },
        "post": {
          "operationId": "CrmController_saveAgendaOrder",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SaveAgendaOrderDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "Saves the whole order of the day (empty = back to the default).",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/nextWork": {
        "get": {
          "operationId": "CrmController_getNextWork",
          "parameters": [
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "description": "Managers: an advisor's id or «all»; default = own.",
              "schema": {
                "maxLength": 64,
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "«کار بعدی» (idea 67): concrete things to do when nothing is booked right now.",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/nextWork/dismiss": {
        "post": {
          "operationId": "CrmController_dismissNextWork",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/DismissNextWorkDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "«بعداً» (a few days) or «نه» (for good), for this viewer.",
          "tags": [
            "Crm"
          ]
        },
        "delete": {
          "operationId": "CrmController_undoNextWorkDismissal",
          "parameters": [
            {
              "name": "key",
              "required": true,
              "in": "query",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "The toast's «برگرداندن».",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/buyerBoard": {
        "get": {
          "operationId": "CrmController_getBuyerBoard",
          "parameters": [
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "description": "Managers only: an advisor id, or \"all\". Ignored for everyone else.",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "search",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "stage",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "LEAD",
                  "NEEDS_ASSESSMENT",
                  "VISIT",
                  "MEETING",
                  "DECISION"
                ]
              }
            },
            {
              "name": "onlyNoNext",
              "required": false,
              "in": "query",
              "description": "Only requests with no next activity.",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "focus",
              "required": false,
              "in": "query",
              "description": "Only the board's exceptions: «عقب‌افتاده» (late next step), «بدون قدم\nبعدی», «نزدیک تعلیق», or «امروز» (next step booked for today). The\nsummary counts stay the whole board's.",
              "schema": {
                "$ref": "#/components/schemas/Object"
              }
            },
            {
              "name": "nextState",
              "required": false,
              "in": "query",
              "schema": {
                "$ref": "#/components/schemas/Object"
              }
            },
            {
              "name": "quietDays",
              "required": false,
              "in": "query",
              "description": "«تکلیف درخواست‌های قدیمی» (idea 49): only requests without movement for at\nleast this many days and no upcoming step, stalest first.",
              "schema": {
                "minimum": 1,
                "type": "number"
              }
            },
            {
              "name": "customerId",
              "required": false,
              "in": "query",
              "description": "One customer's requests (the person page).",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "maximum": 100,
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "«خریداران»: the open purchase requests as leads, by urgency.",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/matches/forEstate": {
        "get": {
          "operationId": "CrmController_getEstateMatches",
          "parameters": [
            {
              "name": "estateId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            },
            {
              "name": "mode",
              "required": false,
              "in": "query",
              "schema": {
                "$ref": "#/components/schemas/Object"
              }
            },
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "maximum": 50,
                "type": "number"
              }
            },
            {
              "name": "onlyMine",
              "required": false,
              "in": "query",
              "description": "Files: only the ones I advise. Buyers: only my own customers.",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "anyRegion",
              "required": false,
              "in": "query",
              "description": "«منطقه» switched off: the region gate opens to the whole property type\n(same deal type), so a neighbour region's files (or buyers) show too.",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "require",
              "required": false,
              "in": "query",
              "description": "«انتخاب معیارها»: criteria that must fit, comma separated («budget,elevator»).",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string",
                  "enum": [
                    "metrage",
                    "budget",
                    "region",
                    "elevator",
                    "parking",
                    "floor",
                    "deed",
                    "buildYear",
                    "rooms",
                    "direction",
                    "exchange"
                  ]
                }
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "«مشتری‌های مناسب» of a file, scored, with the reasons (idea 29).",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/estateWorkspace": {
        "get": {
          "operationId": "CrmController_getEstateWorkspace",
          "parameters": [
            {
              "name": "estateId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "The file page's workspace: its buyer board, open activities and stage counts.",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/estateOffer": {
        "post": {
          "operationId": "CrmController_markEstateOffer",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/MarkEstateOfferDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "«پیشنهاد شد»: this file was offered to this customer.",
          "tags": [
            "Crm"
          ]
        },
        "delete": {
          "operationId": "CrmController_removeEstateOffer",
          "parameters": [
            {
              "name": "estateId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            },
            {
              "name": "customerId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            },
            {
              "name": "requestId",
              "required": false,
              "in": "query",
              "description": "The request it was offered under; without it, the latest offer.",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "Undo «پیشنهاد شد».",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/estateOffer/reaction": {
        "post": {
          "operationId": "CrmController_reactToEstateOffer",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ReactEstateOfferDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "The customer's answer to an offered file, without a visit.",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/recordDeal": {
        "post": {
          "operationId": "CrmController_recordDeal",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/RecordDealDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "«ثبت معامله»: closes the buyer's request (won) and the file together.",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/dealCandidates/files": {
        "get": {
          "operationId": "CrmController_getDealFiles",
          "parameters": [
            {
              "name": "requestId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            },
            {
              "name": "kind",
              "required": false,
              "in": "query",
              "description": "The reason picked: a rent shows rent files, a sale the rest.",
              "schema": {
                "type": "string",
                "enum": [
                  "SALE",
                  "RENT"
                ]
              }
            },
            {
              "name": "q",
              "required": false,
              "in": "query",
              "description": "Title, file code, region or address; a customer's name on the requests' side.",
              "schema": {
                "maxLength": 100,
                "type": "string"
              }
            },
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "maximum": 100,
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "«کدام فایل؟» of a deal: every open file, the most done with this request first.",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/dealCandidates/requests": {
        "get": {
          "operationId": "CrmController_getDealRequests",
          "parameters": [
            {
              "name": "estateId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            },
            {
              "name": "q",
              "required": false,
              "in": "query",
              "description": "Title, file code, region or address; a customer's name on the requests' side.",
              "schema": {
                "maxLength": 100,
                "type": "string"
              }
            },
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "maximum": 100,
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "«به کدام خریدار؟» of a deal: open requests, the most done with this file first.",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/dealAdvisors": {
        "get": {
          "operationId": "CrmController_getDealAdvisors",
          "parameters": [
            {
              "name": "requestId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            },
            {
              "name": "estateId",
              "required": false,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "Who is on a deal: «سهم مشاورها» asks their percents when there are two or more.",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/editDeal": {
        "post": {
          "operationId": "CrmController_editDeal",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/EditDealDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "«ویرایش معامله»: a closed deal's figures and shares, without reopening it.",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/undoDeal": {
        "post": {
          "operationId": "CrmController_undoDeal",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/UndoDealDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "«خروج از آرشیو» of a deal: reopens this side and the deal's other side.",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/staleRequests/archive": {
        "post": {
          "operationId": "CrmController_archiveStaleRequests",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ArchiveStaleRequestsDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "«تکلیف درخواست‌های قدیمی» (idea 49): a manager's bulk close of the quiet requests.",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/matches/forRequest": {
        "get": {
          "operationId": "CrmController_getRequestMatches",
          "parameters": [
            {
              "name": "requestId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            },
            {
              "name": "mode",
              "required": false,
              "in": "query",
              "schema": {
                "$ref": "#/components/schemas/Object"
              }
            },
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "maximum": 50,
                "type": "number"
              }
            },
            {
              "name": "onlyMine",
              "required": false,
              "in": "query",
              "description": "Files: only the ones I advise. Buyers: only my own customers.",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "anyRegion",
              "required": false,
              "in": "query",
              "description": "«منطقه» switched off: the region gate opens to the whole property type\n(same deal type), so a neighbour region's files (or buyers) show too.",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "require",
              "required": false,
              "in": "query",
              "description": "«انتخاب معیارها»: criteria that must fit, comma separated («budget,elevator»).",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string",
                  "enum": [
                    "metrage",
                    "budget",
                    "region",
                    "elevator",
                    "parking",
                    "floor",
                    "deed",
                    "buildYear",
                    "rooms",
                    "direction",
                    "exchange"
                  ]
                }
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "«فایل‌های مناسب» of a purchase request, scored, with the reasons (idea 29).",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/sellerBoard": {
        "get": {
          "operationId": "CrmController_getSellerBoardList",
          "parameters": [
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "description": "Managers only: an advisor id, or \"all\". Ignored for everyone else.",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "search",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "focus",
              "required": false,
              "in": "query",
              "description": "Only the board's exceptions (idea 55, like «خریداران»): late next step,\nno next step, near suspension, a next step booked for today, or past\nits folder's rhythm. The summary counts stay the whole board's.",
              "schema": {
                "$ref": "#/components/schemas/Object"
              }
            },
            {
              "name": "folderId",
              "required": false,
              "in": "query",
              "description": "The list only: one folder (the sorting queue, a full folder's files).",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "quietDays",
              "required": false,
              "in": "query",
              "description": "«فایل‌های قدیمی» (idea 55): only files without movement for at least\nthis many days and no upcoming step, stalest first.",
              "schema": {
                "minimum": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "description": "Rows per folder (the board), or rows (the list).",
              "schema": {
                "minimum": 1,
                "maximum": 200,
                "type": "number"
              }
            },
            {
              "name": "page",
              "required": false,
              "in": "query",
              "description": "The list only.",
              "schema": {
                "minimum": 1,
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "«فروشنده‌ها» as one list (idea 55): «مرور سریع» and «فایل‌های قدیمی».",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/staleFiles/archive": {
        "post": {
          "operationId": "CrmController_archiveStaleFiles",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ArchiveStaleFilesDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "«فایل‌های قدیمی» (idea 55): a manager's bulk close of the quiet files.",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/sellerBoard/folders": {
        "get": {
          "operationId": "CrmController_getSellerBoardFolders",
          "parameters": [
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "description": "Managers only: an advisor id, or \"all\". Ignored for everyone else.",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "search",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "focus",
              "required": false,
              "in": "query",
              "description": "Only the board's exceptions (idea 55, like «خریداران»): late next step,\nno next step, near suspension, a next step booked for today, or past\nits folder's rhythm. The summary counts stay the whole board's.",
              "schema": {
                "$ref": "#/components/schemas/Object"
              }
            },
            {
              "name": "folderId",
              "required": false,
              "in": "query",
              "description": "The list only: one folder (the sorting queue, a full folder's files).",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "quietDays",
              "required": false,
              "in": "query",
              "description": "«فایل‌های قدیمی» (idea 55): only files without movement for at least\nthis many days and no upcoming step, stalest first.",
              "schema": {
                "minimum": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "description": "Rows per folder (the board), or rows (the list).",
              "schema": {
                "minimum": 1,
                "maximum": 200,
                "type": "number"
              }
            },
            {
              "name": "page",
              "required": false,
              "in": "query",
              "description": "The list only.",
              "schema": {
                "minimum": 1,
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "«فروشنده‌ها» in one call (idea 62): the folders with their files, by urgency.",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/fileFolders": {
        "post": {
          "operationId": "CrmController_createFileFolder",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/CreateFileFolderDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/fileFolders/order": {
        "put": {
          "operationId": "CrmController_orderFileFolders",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/OrderFileFoldersDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/fileFolders/place": {
        "post": {
          "operationId": "CrmController_placeFile",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/PlaceFileDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "Moves a file to a folder, for the viewer (a manager: for an advisor, or all of its advisors).",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/fileFolders/{id}": {
        "patch": {
          "operationId": "CrmController_updateFileFolder",
          "parameters": [
            {
              "name": "id",
              "required": true,
              "in": "path",
              "schema": {
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/UpdateFileFolderDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Crm"
          ]
        },
        "delete": {
          "operationId": "CrmController_deleteFileFolder",
          "parameters": [
            {
              "name": "id",
              "required": true,
              "in": "path",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/buyerBoard/columns": {
        "get": {
          "operationId": "CrmController_getBuyerBoardColumns",
          "parameters": [
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "description": "Managers only: an advisor id, or \"all\". Ignored for everyone else.",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "search",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "stage",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "LEAD",
                  "NEEDS_ASSESSMENT",
                  "VISIT",
                  "MEETING",
                  "DECISION"
                ]
              }
            },
            {
              "name": "onlyNoNext",
              "required": false,
              "in": "query",
              "description": "Only requests with no next activity.",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "focus",
              "required": false,
              "in": "query",
              "description": "Only the board's exceptions: «عقب‌افتاده» (late next step), «بدون قدم\nبعدی», «نزدیک تعلیق», or «امروز» (next step booked for today). The\nsummary counts stay the whole board's.",
              "schema": {
                "$ref": "#/components/schemas/Object"
              }
            },
            {
              "name": "nextState",
              "required": false,
              "in": "query",
              "schema": {
                "$ref": "#/components/schemas/Object"
              }
            },
            {
              "name": "quietDays",
              "required": false,
              "in": "query",
              "description": "«تکلیف درخواست‌های قدیمی» (idea 49): only requests without movement for at\nleast this many days and no upcoming step, stalest first.",
              "schema": {
                "minimum": 1,
                "type": "number"
              }
            },
            {
              "name": "customerId",
              "required": false,
              "in": "query",
              "description": "One customer's requests (the person page).",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "maximum": 100,
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "«خریداران» in one call: the first page of every stage + the summary, computed once.",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/leadLane": {
        "get": {
          "operationId": "CrmController_getLeadLane",
          "parameters": [
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "description": "Managers only: an advisor id, or \"all\". Ignored for everyone else.",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "search",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "leadId",
              "required": false,
              "in": "query",
              "description": "One سرنخ only: the drawer opened right after «ثبت سرنخ».",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            },
            {
              "name": "focus",
              "required": false,
              "in": "query",
              "description": "The board's focus pills («نزدیک تعلیق» empties this lane: no clock here).",
              "schema": {
                "$ref": "#/components/schemas/Object"
              }
            },
            {
              "name": "nextState",
              "required": false,
              "in": "query",
              "schema": {
                "$ref": "#/components/schemas/Object"
              }
            },
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "maximum": 200,
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "«سرنخ», the buyers board's first column: people with no request yet.",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/buyerResults": {
        "get": {
          "operationId": "CrmController_getBuyerResults",
          "parameters": [
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "description": "Managers only: an advisor id, or \"all\". Ignored for everyone else.",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "The end of the buyers funnel: deals and drop-off of the last 30 days.",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/people/suggest": {
        "get": {
          "operationId": "CrmController_suggestPeopleFilters",
          "parameters": [
            {
              "name": "q",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "«کاربران» sentence search: types, regions (and advisors for managers) for a typed word.",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/people": {
        "get": {
          "operationId": "CrmController_getPeople",
          "parameters": [
            {
              "name": "userId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "hasAdvisor",
              "required": false,
              "in": "query",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "page",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": false,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 10,
                "type": "number"
              }
            },
            {
              "name": "search",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "categoryIds",
              "required": false,
              "in": "query",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            {
              "name": "dealType",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "FOR_SALE",
                  "FOR_RENT",
                  "PARTICIPATION",
                  "PRE_SALE"
                ]
              }
            },
            {
              "name": "mainCategory",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "RESIDENTIAL",
                  "COMMERCIAL",
                  "INDUSTRIAL",
                  "SERVICE",
                  "VILLA"
                ]
              }
            },
            {
              "name": "labelIds",
              "required": false,
              "in": "query",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            {
              "name": "archiveStatus",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "archiveReason",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "RESERVED",
                  "SOLD",
                  "RENTED",
                  "PURCHASED",
                  "CANCELLED",
                  "WAITING",
                  "ELSEWHERE"
                ]
              }
            },
            {
              "name": "creatorId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "metrageMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "metrageMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "totalPriceMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "totalPriceMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "rahnPriceMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "rahnPriceMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "ejarePriceMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "ejarePriceMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "metragePriceMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "metragePriceMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "floorMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "floorMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "buildYearMin",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "buildYearMax",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "roomCount",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "floorCount",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "floorUnitCount",
              "required": false,
              "in": "query",
              "schema": {
                "type": "number"
              }
            },
            {
              "name": "direction",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "paymentMetod",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "budgetDetail",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "paymentDetail",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "marketEntryAtFrom",
              "required": false,
              "in": "query",
              "schema": {
                "format": "date-time",
                "type": "string"
              }
            },
            {
              "name": "marketEntryAtTo",
              "required": false,
              "in": "query",
              "schema": {
                "format": "date-time",
                "type": "string"
              }
            },
            {
              "name": "createdAtFrom",
              "required": false,
              "in": "query",
              "schema": {
                "format": "date-time",
                "type": "string"
              }
            },
            {
              "name": "createdAtTo",
              "required": false,
              "in": "query",
              "schema": {
                "format": "date-time",
                "type": "string"
              }
            },
            {
              "name": "segment",
              "required": false,
              "in": "query",
              "schema": {
                "$ref": "#/components/schemas/Object"
              }
            },
            {
              "name": "scopeAdvisorId",
              "required": false,
              "in": "query",
              "description": "Managers only: one advisor's people; none or \"all\" = everyone.",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "forEstate",
              "required": false,
              "in": "query",
              "description": "Buyers for this file: its type, deal and price prefill the request filters.",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "inactive",
              "required": false,
              "in": "query",
              "description": "Only frozen (inactive) people.",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "roleNames",
              "required": false,
              "in": "query",
              "description": "Access role names (e.g. «خریدار»), comma separated.",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            {
              "name": "phone",
              "required": false,
              "in": "query",
              "description": "A phone number or its start, as detected by the search field (digits only).",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "code",
              "required": false,
              "in": "query",
              "description": "A user code («#12»), as detected by the search field.",
              "schema": {
                "minimum": 1,
                "maximum": 2147483647,
                "type": "number"
              }
            },
            {
              "name": "typeIds",
              "required": false,
              "in": "query",
              "description": "Property types (sentence-search chips); several = any of them.",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            {
              "name": "regionIds",
              "required": false,
              "in": "query",
              "description": "Regions (with their sub-regions); ANDed with the types.",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            },
            {
              "name": "cold",
              "required": false,
              "in": "query",
              "description": "«سرد شده‌ها»: open requests, none touched in COLD_DAYS.",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "late",
              "required": false,
              "in": "query",
              "description": "«قدم عقب‌افتاده»: people whose soonest open step has passed (the amber dot).",
              "schema": {
                "type": "boolean"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "«کاربران»: people in the viewer's scope, filterable by their open requests.",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/activityCatalog": {
        "get": {
          "operationId": "CrmController_getActivityCatalog",
          "parameters": [],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "هدف‌ها (با نتیجه‌ها) و کانال‌های تبلیغ فعال، برای فرم ساخت و ثبت نتیجه.",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/activitySettings": {
        "get": {
          "operationId": "CrmController_getActivitySettings",
          "parameters": [],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "«تنظیمات فعالیت‌ها»: هدف‌های تماس، نتیجه‌ها، کانال‌ها و پیشنهادها (غیرفعال‌ها هم). فقط مدیر.",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/activitySettings/goal": {
        "post": {
          "operationId": "CrmController_saveActivityGoal",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SaveActivityGoalDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/activitySettings/outcome": {
        "post": {
          "operationId": "CrmController_saveActivityGoalOutcome",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SaveActivityGoalOutcomeDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/activitySettings/channel": {
        "post": {
          "operationId": "CrmController_saveAdChannel",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SaveAdChannelDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/activitySettings/rule": {
        "post": {
          "operationId": "CrmController_saveNextActionRule",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SaveNextActionRuleDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/activitySettings/reorder": {
        "post": {
          "operationId": "CrmController_reorderActivitySettings",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ReorderActivitySettingsDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/undatedTasks": {
        "get": {
          "operationId": "CrmController_getUndatedTasks",
          "parameters": [
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "schema": {}
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "فعالیت‌های باز بدون تاریخ کاربر («صف کارها»)، از قدیمی‌ترین.",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/taskTitleSuggestions": {
        "get": {
          "operationId": "CrmController_getTaskTitleSuggestions",
          "parameters": [
            {
              "name": "search",
              "required": false,
              "in": "query",
              "schema": {}
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "پیشنهاد عنوان برای «کار دیگر».",
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/recordOutcome": {
        "post": {
          "operationId": "CrmController_recordOutcome",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/RecordActivityOutcomeDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/getRelatedCustomers": {
        "get": {
          "operationId": "CrmController_getRelatedCustomers",
          "parameters": [
            {
              "name": "onlyMine",
              "required": false,
              "in": "query",
              "description": "اگر true باشد فقط درخواست‌های مرتبط خود مشاور لاگین‌شده برگردانده می‌شود؛ در غیر این صورت همه درخواست‌های مرتبط",
              "schema": {
                "default": false,
                "type": "boolean"
              }
            },
            {
              "name": "estateId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            },
            {
              "name": "filters",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "page",
              "required": true,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": true,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 10,
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetRelatedCustomersResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/getRelatedEstates": {
        "get": {
          "operationId": "CrmController_getRelatedEstates",
          "parameters": [
            {
              "name": "onlyMine",
              "required": false,
              "in": "query",
              "description": "اگر true باشد فقط ملک‌های مرتبط خود مشاور لاگین‌شده برگردانده می‌شود؛ در غیر این صورت همه ملک‌های مرتبط",
              "schema": {
                "default": false,
                "type": "boolean"
              }
            },
            {
              "name": "requestId",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            },
            {
              "name": "filters",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "page",
              "required": true,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": true,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 10,
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetRelatedEstateResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/getAllAgenda": {
        "get": {
          "operationId": "CrmController_getAllAgenda",
          "parameters": [
            {
              "name": "from",
              "required": false,
              "in": "query",
              "schema": {
                "format": "date-time",
                "type": "string"
              }
            },
            {
              "name": "to",
              "required": false,
              "in": "query",
              "schema": {
                "format": "date-time",
                "type": "string"
              }
            },
            {
              "name": "types",
              "required": false,
              "in": "query",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string",
                  "enum": [
                    "TASK",
                    "MEETING",
                    "VISIT"
                  ]
                }
              }
            },
            {
              "name": "statuses",
              "required": false,
              "in": "query",
              "description": "فیلتر روی وضعیتِ محاسبه‌شده (مثلاً فقط OVERDUE برای نوار «نیازمند اقدام»).",
              "schema": {
                "type": "array",
                "items": {
                  "type": "string",
                  "enum": [
                    "PENDING",
                    "DONE",
                    "OVERDUE",
                    "CANCELED"
                  ]
                }
              }
            },
            {
              "name": "customerId",
              "required": false,
              "in": "query",
              "description": "Only activities with this customer (the person page).",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "requestId",
              "required": false,
              "in": "query",
              "description": "With `customerId`: only this request's activities, plus the ones recorded\nwith no request (the buyer drawer, 2026-10-26 «Per request»).",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "withOwnedFiles",
              "required": false,
              "in": "query",
              "description": "With `customerId`: also the activities on files that person owns (a\nvisit to their unit, a meeting about their file), marked\n`payload.onOwnedFile`.",
              "schema": {
                "type": "boolean"
              }
            },
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "description": "Managers only: whose Activities — an advisor's id, or `all` for everyone.\nNone = the viewer's own; ignored for anyone else.",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "page",
              "required": true,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": true,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 10,
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetAgendaResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/pendingMeetingReviews": {
        "get": {
          "operationId": "CrmController_getPendingMeetingReviews",
          "parameters": [],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/crm/nextActionSuggestions": {
        "get": {
          "operationId": "CrmController_getNextActionSuggestions",
          "parameters": [
            {
              "name": "sourceType",
              "required": true,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "CALL",
                  "VISIT",
                  "MEETING",
                  "AD",
                  "INSPECTION",
                  "TASK"
                ]
              }
            },
            {
              "name": "outcome",
              "required": false,
              "in": "query",
              "description": "برای تماس قدیمی (بدون هدف) یکی از CallOutcome، برای بازدید/جلسه یکی از\nActionResult. برای فعالیت هدف‌دار به‌جای آن goalOutcomeId فرستاده می‌شود.",
              "schema": {
                "$ref": "#/components/schemas/Object"
              }
            },
            {
              "name": "goalOutcomeId",
              "required": false,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            },
            {
              "name": "leadId",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "itemType",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "TASK",
                  "MEETING",
                  "VISIT"
                ]
              }
            },
            {
              "name": "itemId",
              "required": false,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetNextActionSuggestionsResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Crm"
          ]
        }
      },
      "/api/v1/suggestions/summary": {
        "get": {
          "operationId": "SuggestionsController_getSummary",
          "parameters": [],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetSuggestionsSummaryResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Suggestions"
          ]
        }
      },
      "/api/v1/suggestions/settings": {
        "get": {
          "operationId": "SuggestionsController_getSettings",
          "parameters": [],
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetAiSuggestionSettingsResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Suggestions"
          ]
        },
        "patch": {
          "operationId": "SuggestionsController_updateSettings",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/UpdateAiSuggestionSettingsDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": "",
              "content": {
                "application/json": {
                  "schema": {
                    "$ref": "#/components/schemas/GetAiSuggestionSettingsResponseDto"
                  }
                }
              }
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Suggestions"
          ]
        }
      },
      "/api/v1/report/weekly-targets": {
        "get": {
          "operationId": "ReportController_getWeeklyTargets",
          "parameters": [
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "schema": {}
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "report"
          ]
        },
        "put": {
          "operationId": "ReportController_saveWeeklyTargets",
          "parameters": [],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "report"
          ]
        }
      },
      "/api/v1/report/summary": {
        "get": {
          "operationId": "ReportController_getSummary",
          "parameters": [
            {
              "name": "summaryScope",
              "required": false,
              "in": "query",
              "description": "محدود کردن موجودی گزارش خلاصه به موارد ثبت‌شده در دوره",
              "schema": {
                "type": "string",
                "enum": [
                  "period"
                ]
              }
            },
            {
              "name": "from",
              "required": false,
              "in": "query",
              "description": "شروع دوره (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "to",
              "required": false,
              "in": "query",
              "description": "پایان دوره (ISO، معمولاً اکنون)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevFrom",
              "required": false,
              "in": "query",
              "description": "شروع دوره‌ی مقایسه (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevTo",
              "required": false,
              "in": "query",
              "description": "پایان دوره‌ی مقایسه، هم‌طول دوره (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevEnd",
              "required": false,
              "in": "query",
              "description": "تا کجا خط جمع دوره‌ی قبل کشیده شود (ISO؛ برای «این ماه» = پایان ماه قبل)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "description": "فقط مالک/سوپریوزر: شناسه‌ی مشاور یا «all» (پیش‌فرض کل دفتر)؛ بقیه فقط خودشان",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "report"
          ]
        }
      },
      "/api/v1/report/overview": {
        "get": {
          "operationId": "ReportController_getOverview",
          "parameters": [
            {
              "name": "summaryScope",
              "required": false,
              "in": "query",
              "description": "محدود کردن موجودی گزارش خلاصه به موارد ثبت‌شده در دوره",
              "schema": {
                "type": "string",
                "enum": [
                  "period"
                ]
              }
            },
            {
              "name": "from",
              "required": false,
              "in": "query",
              "description": "شروع دوره (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "to",
              "required": false,
              "in": "query",
              "description": "پایان دوره (ISO، معمولاً اکنون)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevFrom",
              "required": false,
              "in": "query",
              "description": "شروع دوره‌ی مقایسه (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevTo",
              "required": false,
              "in": "query",
              "description": "پایان دوره‌ی مقایسه، هم‌طول دوره (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevEnd",
              "required": false,
              "in": "query",
              "description": "تا کجا خط جمع دوره‌ی قبل کشیده شود (ISO؛ برای «این ماه» = پایان ماه قبل)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "description": "فقط مالک/سوپریوزر: شناسه‌ی مشاور یا «all» (پیش‌فرض کل دفتر)؛ بقیه فقط خودشان",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "report"
          ]
        }
      },
      "/api/v1/report/deals": {
        "get": {
          "operationId": "ReportController_getDeals",
          "parameters": [
            {
              "name": "summaryScope",
              "required": false,
              "in": "query",
              "description": "محدود کردن موجودی گزارش خلاصه به موارد ثبت‌شده در دوره",
              "schema": {
                "type": "string",
                "enum": [
                  "period"
                ]
              }
            },
            {
              "name": "from",
              "required": false,
              "in": "query",
              "description": "شروع دوره (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "to",
              "required": false,
              "in": "query",
              "description": "پایان دوره (ISO، معمولاً اکنون)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevFrom",
              "required": false,
              "in": "query",
              "description": "شروع دوره‌ی مقایسه (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevTo",
              "required": false,
              "in": "query",
              "description": "پایان دوره‌ی مقایسه، هم‌طول دوره (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevEnd",
              "required": false,
              "in": "query",
              "description": "تا کجا خط جمع دوره‌ی قبل کشیده شود (ISO؛ برای «این ماه» = پایان ماه قبل)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "description": "فقط مالک/سوپریوزر: شناسه‌ی مشاور یا «all» (پیش‌فرض کل دفتر)؛ بقیه فقط خودشان",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "report"
          ]
        }
      },
      "/api/v1/report/buyers": {
        "get": {
          "operationId": "ReportController_getBuyers",
          "parameters": [
            {
              "name": "summaryScope",
              "required": false,
              "in": "query",
              "description": "محدود کردن موجودی گزارش خلاصه به موارد ثبت‌شده در دوره",
              "schema": {
                "type": "string",
                "enum": [
                  "period"
                ]
              }
            },
            {
              "name": "from",
              "required": false,
              "in": "query",
              "description": "شروع دوره (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "to",
              "required": false,
              "in": "query",
              "description": "پایان دوره (ISO، معمولاً اکنون)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevFrom",
              "required": false,
              "in": "query",
              "description": "شروع دوره‌ی مقایسه (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevTo",
              "required": false,
              "in": "query",
              "description": "پایان دوره‌ی مقایسه، هم‌طول دوره (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevEnd",
              "required": false,
              "in": "query",
              "description": "تا کجا خط جمع دوره‌ی قبل کشیده شود (ISO؛ برای «این ماه» = پایان ماه قبل)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "description": "فقط مالک/سوپریوزر: شناسه‌ی مشاور یا «all» (پیش‌فرض کل دفتر)؛ بقیه فقط خودشان",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "report"
          ]
        }
      },
      "/api/v1/report/leads": {
        "get": {
          "operationId": "ReportController_getLeads",
          "parameters": [
            {
              "name": "summaryScope",
              "required": false,
              "in": "query",
              "description": "محدود کردن موجودی گزارش خلاصه به موارد ثبت‌شده در دوره",
              "schema": {
                "type": "string",
                "enum": [
                  "period"
                ]
              }
            },
            {
              "name": "from",
              "required": false,
              "in": "query",
              "description": "شروع دوره (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "to",
              "required": false,
              "in": "query",
              "description": "پایان دوره (ISO، معمولاً اکنون)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevFrom",
              "required": false,
              "in": "query",
              "description": "شروع دوره‌ی مقایسه (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevTo",
              "required": false,
              "in": "query",
              "description": "پایان دوره‌ی مقایسه، هم‌طول دوره (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevEnd",
              "required": false,
              "in": "query",
              "description": "تا کجا خط جمع دوره‌ی قبل کشیده شود (ISO؛ برای «این ماه» = پایان ماه قبل)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "description": "فقط مالک/سوپریوزر: شناسه‌ی مشاور یا «all» (پیش‌فرض کل دفتر)؛ بقیه فقط خودشان",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "report"
          ]
        }
      },
      "/api/v1/report/sellers": {
        "get": {
          "operationId": "ReportController_getSellers",
          "parameters": [
            {
              "name": "summaryScope",
              "required": false,
              "in": "query",
              "description": "محدود کردن موجودی گزارش خلاصه به موارد ثبت‌شده در دوره",
              "schema": {
                "type": "string",
                "enum": [
                  "period"
                ]
              }
            },
            {
              "name": "from",
              "required": false,
              "in": "query",
              "description": "شروع دوره (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "to",
              "required": false,
              "in": "query",
              "description": "پایان دوره (ISO، معمولاً اکنون)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevFrom",
              "required": false,
              "in": "query",
              "description": "شروع دوره‌ی مقایسه (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevTo",
              "required": false,
              "in": "query",
              "description": "پایان دوره‌ی مقایسه، هم‌طول دوره (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevEnd",
              "required": false,
              "in": "query",
              "description": "تا کجا خط جمع دوره‌ی قبل کشیده شود (ISO؛ برای «این ماه» = پایان ماه قبل)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "description": "فقط مالک/سوپریوزر: شناسه‌ی مشاور یا «all» (پیش‌فرض کل دفتر)؛ بقیه فقط خودشان",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "report"
          ]
        }
      },
      "/api/v1/report/team": {
        "get": {
          "operationId": "ReportController_getTeam",
          "parameters": [
            {
              "name": "summaryScope",
              "required": false,
              "in": "query",
              "description": "محدود کردن موجودی گزارش خلاصه به موارد ثبت‌شده در دوره",
              "schema": {
                "type": "string",
                "enum": [
                  "period"
                ]
              }
            },
            {
              "name": "from",
              "required": false,
              "in": "query",
              "description": "شروع دوره (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "to",
              "required": false,
              "in": "query",
              "description": "پایان دوره (ISO، معمولاً اکنون)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevFrom",
              "required": false,
              "in": "query",
              "description": "شروع دوره‌ی مقایسه (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevTo",
              "required": false,
              "in": "query",
              "description": "پایان دوره‌ی مقایسه، هم‌طول دوره (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevEnd",
              "required": false,
              "in": "query",
              "description": "تا کجا خط جمع دوره‌ی قبل کشیده شود (ISO؛ برای «این ماه» = پایان ماه قبل)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "description": "فقط مالک/سوپریوزر: شناسه‌ی مشاور یا «all» (پیش‌فرض کل دفتر)؛ بقیه فقط خودشان",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "report"
          ]
        }
      },
      "/api/v1/report/collab": {
        "get": {
          "operationId": "ReportController_getCollab",
          "parameters": [
            {
              "name": "summaryScope",
              "required": false,
              "in": "query",
              "description": "محدود کردن موجودی گزارش خلاصه به موارد ثبت‌شده در دوره",
              "schema": {
                "type": "string",
                "enum": [
                  "period"
                ]
              }
            },
            {
              "name": "from",
              "required": false,
              "in": "query",
              "description": "شروع دوره (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "to",
              "required": false,
              "in": "query",
              "description": "پایان دوره (ISO، معمولاً اکنون)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevFrom",
              "required": false,
              "in": "query",
              "description": "شروع دوره‌ی مقایسه (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevTo",
              "required": false,
              "in": "query",
              "description": "پایان دوره‌ی مقایسه، هم‌طول دوره (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevEnd",
              "required": false,
              "in": "query",
              "description": "تا کجا خط جمع دوره‌ی قبل کشیده شود (ISO؛ برای «این ماه» = پایان ماه قبل)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "description": "فقط مالک/سوپریوزر: شناسه‌ی مشاور یا «all» (پیش‌فرض کل دفتر)؛ بقیه فقط خودشان",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "summary": "«همکاری‌ها» (idea 71): an advisor their own, a manager the office or one advisor.",
          "tags": [
            "report"
          ]
        }
      },
      "/api/v1/report/website": {
        "get": {
          "operationId": "ReportController_getWebsite",
          "parameters": [
            {
              "name": "summaryScope",
              "required": false,
              "in": "query",
              "description": "محدود کردن موجودی گزارش خلاصه به موارد ثبت‌شده در دوره",
              "schema": {
                "type": "string",
                "enum": [
                  "period"
                ]
              }
            },
            {
              "name": "from",
              "required": false,
              "in": "query",
              "description": "شروع دوره (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "to",
              "required": false,
              "in": "query",
              "description": "پایان دوره (ISO، معمولاً اکنون)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevFrom",
              "required": false,
              "in": "query",
              "description": "شروع دوره‌ی مقایسه (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevTo",
              "required": false,
              "in": "query",
              "description": "پایان دوره‌ی مقایسه، هم‌طول دوره (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "prevEnd",
              "required": false,
              "in": "query",
              "description": "تا کجا خط جمع دوره‌ی قبل کشیده شود (ISO؛ برای «این ماه» = پایان ماه قبل)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "description": "فقط مالک/سوپریوزر: شناسه‌ی مشاور یا «all» (پیش‌فرض کل دفتر)؛ بقیه فقط خودشان",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "report"
          ]
        }
      },
      "/api/v1/report/advisor": {
        "get": {
          "operationId": "ReportController_getAdvisorReport",
          "parameters": [
            {
              "name": "from",
              "required": false,
              "in": "query",
              "description": "شروع بازه (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "to",
              "required": false,
              "in": "query",
              "description": "پایان بازه (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "description": "فقط برای مالک/سوپریوزر؛ در غیر این صورت نادیده گرفته می‌شود",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "report"
          ]
        }
      },
      "/api/v1/report/funnel": {
        "get": {
          "operationId": "ReportController_getFunnelReport",
          "parameters": [
            {
              "name": "from",
              "required": false,
              "in": "query",
              "description": "شروع بازه‌ی ورود به قیف (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "to",
              "required": false,
              "in": "query",
              "description": "پایان بازه‌ی ورود به قیف (ISO)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "description": "فقط مالک/سوپریوزر: شناسه‌ی مشاور یا «all» (پیش‌فرض همه)؛ بقیه فقط خودشان",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "report"
          ]
        }
      },
      "/api/v1/report/targets": {
        "get": {
          "operationId": "ReportController_getTargets",
          "parameters": [
            {
              "name": "month",
              "required": false,
              "in": "query",
              "description": "ماه شمسی «YYYY-MM» (پیش‌فرض ماه جاری)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "description": "فقط مالک/سوپریوزر: شناسه‌ی مشاور یا «all» (پیش‌فرض کل دفتر)",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "report"
          ]
        },
        "put": {
          "operationId": "ReportController_saveTargets",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SaveReportTargetsDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "report"
          ]
        }
      },
      "/api/v1/report/targets/rows": {
        "get": {
          "operationId": "ReportController_getTargetRows",
          "parameters": [
            {
              "name": "month",
              "required": false,
              "in": "query",
              "description": "ماه شمسی «YYYY-MM» (پیش‌فرض ماه جاری)",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "advisorId",
              "required": false,
              "in": "query",
              "description": "فقط مالک/سوپریوزر: شناسه‌ی مشاور یا «all» (پیش‌فرض کل دفتر)",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "report"
          ]
        }
      },
      "/api/v1/request-suspension/preview": {
        "get": {
          "operationId": "RequestSuspensionController_preview",
          "parameters": [],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "RequestSuspension"
          ]
        }
      },
      "/api/v1/public/website/pageview": {
        "post": {
          "operationId": "PublicWebsiteController_pageView",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/WebsitePageViewDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "summary": "A page of the site was opened (آمار بازدید).",
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/public/website/otp/send": {
        "post": {
          "operationId": "PublicWebsiteController_sendOtp",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SendWebsiteOtpDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/public/website/otp/verify": {
        "post": {
          "operationId": "PublicWebsiteController_verifyOtp",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/VerifyWebsiteOtpDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/public/website/photo": {
        "post": {
          "operationId": "PublicWebsiteController_uploadPhoto",
          "parameters": [
            {
              "name": "token",
              "required": true,
              "in": "query",
              "description": "The form token from `otp/verify` (query, not a header: the panel's auth reads the header).",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "201": {
              "description": ""
            }
          },
          "summary": "One photo of a «درخواست فروش» form (multipart, field `file`).",
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/public/website/resume": {
        "post": {
          "operationId": "PublicWebsiteController_uploadResume",
          "parameters": [
            {
              "name": "token",
              "required": true,
              "in": "query",
              "description": "The form token from `otp/verify` (query, not a header: the panel's auth reads the header).",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "201": {
              "description": ""
            }
          },
          "summary": "The resume of a «همکاری با ما» form (multipart, field `file`).",
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/public/website/career": {
        "post": {
          "operationId": "PublicWebsiteController_career",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/WebsiteCareerDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "summary": "«همکاری با ما».",
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/public/website/buyRequest": {
        "post": {
          "operationId": "PublicWebsiteController_buyRequest",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/WebsiteBuyRequestDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "summary": "«درخواست خرید».",
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/public/website/sellEstate": {
        "post": {
          "operationId": "PublicWebsiteController_sellEstate",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/WebsiteSellEstateDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "summary": "«درخواست فروش».",
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/public/website/visit": {
        "post": {
          "operationId": "PublicWebsiteController_visit",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/WebsiteVisitRequestDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "summary": "«درخواست بازدید» of a listing.",
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/public/account/session": {
        "post": {
          "operationId": "SiteAccountController_signIn",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SiteSignInDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/public/account/form-token": {
        "post": {
          "operationId": "SiteAccountController_formToken",
          "parameters": [
            {
              "name": "x-site-token",
              "required": true,
              "in": "header",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "201": {
              "description": ""
            }
          },
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/public/account/me": {
        "get": {
          "operationId": "SiteAccountController_me",
          "parameters": [
            {
              "name": "x-site-token",
              "required": true,
              "in": "header",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "tags": [
            "public"
          ]
        },
        "patch": {
          "operationId": "SiteAccountController_updateMe",
          "parameters": [
            {
              "name": "x-site-token",
              "required": true,
              "in": "header",
              "schema": {
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SiteProfileDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": ""
            }
          },
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/public/account/requests": {
        "get": {
          "operationId": "SiteAccountController_requests",
          "parameters": [
            {
              "name": "x-site-token",
              "required": true,
              "in": "header",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/public/account/saved": {
        "get": {
          "operationId": "SiteAccountController_saved",
          "parameters": [
            {
              "name": "x-site-token",
              "required": true,
              "in": "header",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "tags": [
            "public"
          ]
        },
        "post": {
          "operationId": "SiteAccountController_save",
          "parameters": [
            {
              "name": "x-site-token",
              "required": true,
              "in": "header",
              "schema": {
                "type": "string"
              }
            }
          ],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SaveEstateDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/public/account/saved/{estateId}": {
        "delete": {
          "operationId": "SiteAccountController_unsave",
          "parameters": [
            {
              "name": "estateId",
              "required": true,
              "in": "path",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "x-site-token",
              "required": true,
              "in": "header",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/websiteInbox/count": {
        "get": {
          "operationId": "WebsiteInboxController_count",
          "parameters": [],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "websiteInbox"
          ]
        }
      },
      "/api/v1/websiteInbox/list": {
        "get": {
          "operationId": "WebsiteInboxController_list",
          "parameters": [
            {
              "name": "status",
              "required": false,
              "in": "query",
              "schema": {
                "default": "PENDING",
                "type": "string",
                "enum": [
                  "PENDING",
                  "ASSIGNED",
                  "REJECTED"
                ]
              }
            },
            {
              "name": "kind",
              "required": false,
              "in": "query",
              "schema": {
                "type": "string",
                "enum": [
                  "BUY_REQUEST",
                  "SELL_ESTATE",
                  "VISIT",
                  "CAREER"
                ]
              }
            },
            {
              "name": "search",
              "required": false,
              "in": "query",
              "description": "Name, phone or the inbox number.",
              "schema": {
                "maxLength": 80,
                "type": "string"
              }
            },
            {
              "name": "page",
              "required": true,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": true,
              "in": "query",
              "schema": {
                "minimum": 1,
                "maximum": 100,
                "default": 30,
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "websiteInbox"
          ]
        }
      },
      "/api/v1/websiteInbox/get": {
        "get": {
          "operationId": "WebsiteInboxController_get",
          "parameters": [
            {
              "name": "id",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "websiteInbox"
          ]
        }
      },
      "/api/v1/websiteInbox/visit/customer": {
        "post": {
          "operationId": "WebsiteInboxController_visitCustomer",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/WebsiteSubmissionIdDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "websiteInbox"
          ]
        }
      },
      "/api/v1/websiteInbox/visit/request": {
        "post": {
          "operationId": "WebsiteInboxController_visitRequest",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/WebsiteSubmissionIdDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "websiteInbox"
          ]
        }
      },
      "/api/v1/websiteInbox/visit/handled": {
        "post": {
          "operationId": "WebsiteInboxController_visitHandled",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/VisitHandledDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "websiteInbox"
          ]
        }
      },
      "/api/v1/websiteInbox/leadDraft": {
        "get": {
          "operationId": "WebsiteInboxController_leadDraft",
          "parameters": [
            {
              "name": "leadId",
              "required": true,
              "in": "query",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "websiteInbox"
          ]
        }
      },
      "/api/v1/websiteInbox/advisors": {
        "get": {
          "operationId": "WebsiteInboxController_advisors",
          "parameters": [],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "websiteInbox"
          ]
        }
      },
      "/api/v1/websiteInbox/assign": {
        "post": {
          "operationId": "WebsiteInboxController_assign",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/AssignWebsiteSubmissionDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "websiteInbox"
          ]
        }
      },
      "/api/v1/websiteInbox/invite": {
        "post": {
          "operationId": "WebsiteInboxController_invite",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/InviteWebsiteCareerDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "websiteInbox"
          ]
        }
      },
      "/api/v1/websiteInbox/reject": {
        "post": {
          "operationId": "WebsiteInboxController_reject",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/RejectWebsiteSubmissionDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "websiteInbox"
          ]
        }
      },
      "/api/v1/websiteInbox/reopen": {
        "post": {
          "operationId": "WebsiteInboxController_reopen",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/WebsiteSubmissionIdDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "websiteInbox"
          ]
        }
      },
      "/api/v1/blog/list": {
        "get": {
          "operationId": "BlogController_list",
          "parameters": [
            {
              "name": "status",
              "required": false,
              "in": "query",
              "schema": {
                "$ref": "#/components/schemas/Object"
              }
            },
            {
              "name": "search",
              "required": false,
              "in": "query",
              "schema": {
                "maxLength": 80,
                "type": "string"
              }
            },
            {
              "name": "page",
              "required": true,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": true,
              "in": "query",
              "schema": {
                "minimum": 1,
                "maximum": 100,
                "default": 24,
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "blog"
          ]
        }
      },
      "/api/v1/blog/get": {
        "get": {
          "operationId": "BlogController_get",
          "parameters": [
            {
              "name": "id",
              "required": true,
              "in": "query",
              "schema": {
                "format": "uuid",
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "blog"
          ]
        }
      },
      "/api/v1/blog/save": {
        "post": {
          "operationId": "BlogController_save",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/SaveBlogPostDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "blog"
          ]
        }
      },
      "/api/v1/blog/publish": {
        "post": {
          "operationId": "BlogController_publish",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/PublishToggleDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "blog"
          ]
        }
      },
      "/api/v1/blog/delete": {
        "post": {
          "operationId": "BlogController_remove",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/BlogIdDto"
                }
              }
            }
          },
          "responses": {
            "201": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "blog"
          ]
        }
      },
      "/api/v1/public/blog/list": {
        "get": {
          "operationId": "PublicBlogController_list",
          "parameters": [
            {
              "name": "category",
              "required": false,
              "in": "query",
              "schema": {
                "$ref": "#/components/schemas/Object"
              }
            },
            {
              "name": "format",
              "required": false,
              "in": "query",
              "schema": {
                "$ref": "#/components/schemas/Object"
              }
            },
            {
              "name": "search",
              "required": false,
              "in": "query",
              "schema": {
                "maxLength": 80,
                "type": "string"
              }
            },
            {
              "name": "page",
              "required": true,
              "in": "query",
              "schema": {
                "minimum": 1,
                "default": 1,
                "type": "number"
              }
            },
            {
              "name": "limit",
              "required": true,
              "in": "query",
              "schema": {
                "minimum": 1,
                "maximum": 48,
                "default": 6,
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/public/blog/slugs": {
        "get": {
          "operationId": "PublicBlogController_slugs",
          "parameters": [],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/public/blog/post/{slug}": {
        "get": {
          "operationId": "PublicBlogController_post",
          "parameters": [
            {
              "name": "slug",
              "required": true,
              "in": "path",
              "schema": {
                "type": "string"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/public/blog/post/{slug}/related": {
        "get": {
          "operationId": "PublicBlogController_related",
          "parameters": [
            {
              "name": "slug",
              "required": true,
              "in": "path",
              "schema": {
                "type": "string"
              }
            },
            {
              "name": "limit",
              "required": true,
              "in": "query",
              "schema": {
                "minimum": 1,
                "maximum": 12,
                "default": 3,
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/guide/me": {
        "get": {
          "operationId": "GuideController_get",
          "parameters": [],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Guide"
          ]
        },
        "patch": {
          "operationId": "GuideController_update",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/UpdateGuideDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "Guide"
          ]
        }
      },
      "/api/v1/public/advisor": {
        "get": {
          "operationId": "PublicAdvisorController_list",
          "parameters": [],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/public/advisor/{code}": {
        "get": {
          "operationId": "PublicAdvisorController_one",
          "parameters": [
            {
              "name": "code",
              "required": true,
              "in": "path",
              "schema": {
                "type": "number"
              }
            }
          ],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "tags": [
            "public"
          ]
        }
      },
      "/api/v1/advisorPage": {
        "get": {
          "operationId": "AdvisorPageController_get",
          "parameters": [],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "AdvisorPage"
          ]
        }
      },
      "/api/v1/advisorPage/bio": {
        "put": {
          "operationId": "AdvisorPageController_updateBio",
          "parameters": [],
          "requestBody": {
            "required": true,
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/UpdateAdvisorBioDto"
                }
              }
            }
          },
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "AdvisorPage"
          ]
        }
      },
      "/api/v1/frontDesk/myEntries": {
        "get": {
          "operationId": "FrontDeskController_myEntries",
          "parameters": [],
          "responses": {
            "200": {
              "description": ""
            }
          },
          "security": [
            {
              "bearer": []
            }
          ],
          "tags": [
            "frontDesk"
          ]
        }
      }
    },
    "info": {
      "title": "inji soodish kojis?",
      "description": "api documantion",
      "version": "1.0.0",
      "contact": {}
    },
    "tags": [],
    "servers": [],
    "components": {
      "securitySchemes": {
        "bearer": {
          "scheme": "bearer",
          "bearerFormat": "JWT",
          "type": "http"
        }
      },
      "schemas": {
        "LoginDto": {
          "type": "object",
          "properties": {
            "phoneNumber": {
              "type": "string"
            },
            "code": {
              "type": "string"
            },
            "password": {
              "type": "string"
            },
            "token": {
              "type": "string"
            },
            "firstName": {
              "type": "string"
            },
            "lastName": {
              "type": "string"
            }
          },
          "required": [
            "phoneNumber"
          ]
        },
        "AuthTokenResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            },
            "accessToken": {
              "type": "string"
            },
            "refreshToken": {
              "type": "string"
            }
          },
          "required": [
            "message",
            "accessToken",
            "refreshToken"
          ]
        },
        "ForgetPasswordDto": {
          "type": "object",
          "properties": {
            "phoneNumber": {
              "type": "string"
            },
            "code": {
              "type": "string"
            },
            "token": {
              "type": "string"
            },
            "password": {
              "type": "string"
            },
            "repeatPassword": {
              "type": "string"
            }
          },
          "required": [
            "phoneNumber"
          ]
        },
        "MessageResponse": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            }
          },
          "required": [
            "message"
          ]
        },
        "RefreshTokenDto": {
          "type": "object",
          "properties": {
            "refresh_token": {
              "type": "string"
            }
          },
          "required": [
            "refresh_token"
          ]
        },
        "ParentCategoryDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "name": {
              "type": "string"
            }
          },
          "required": [
            "id",
            "name"
          ]
        },
        "CategoryInfoDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "name": {
              "type": "string"
            },
            "parents": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/ParentCategoryDto"
              }
            }
          },
          "required": [
            "id",
            "name",
            "parents"
          ]
        },
        "StructuredPermissionDto": {
          "type": "object",
          "properties": {
            "categoryId": {
              "type": "string",
              "nullable": true
            },
            "category": {
              "nullable": true,
              "type": "object",
              "allOf": [
                {
                  "$ref": "#/components/schemas/CategoryInfoDto"
                }
              ]
            },
            "permissions": {
              "type": "array",
              "items": {
                "type": "string",
                "enum": [
                  "CREATE_ESTATE",
                  "MANAGE_ESTATE",
                  "ASSIGN_ADVISOR",
                  "EDIT_ESTATE",
                  "GET_ARCHIVE",
                  "GET_ESTATE",
                  "GET_ESTATE_ADDRESS",
                  "GET_ESTATE_OWNERS",
                  "EDIT_USERS",
                  "GET_USER",
                  "CREATE_CAT",
                  "EDIT_CAT",
                  "GET_CAT",
                  "MANAGE_SESSION",
                  "CREATE_SESSION",
                  "GET_SESSION",
                  "SUPER_USER",
                  "USER",
                  "OWNER"
                ]
              }
            }
          },
          "required": [
            "categoryId",
            "category",
            "permissions"
          ]
        },
        "UserDataDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "email": {
              "type": "string"
            },
            "firstName": {
              "type": "string"
            },
            "lastName": {
              "type": "string"
            },
            "phoneNumber": {
              "type": "string"
            },
            "isActive": {
              "type": "boolean"
            },
            "accessPerms": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/StructuredPermissionDto"
              }
            },
            "birthDate": {
              "type": "string"
            },
            "education": {
              "type": "string"
            },
            "currentResidence": {
              "type": "string",
              "nullable": true
            },
            "job": {
              "type": "string",
              "nullable": true
            },
            "creatorId": {
              "type": "string",
              "nullable": true
            },
            "userCode": {
              "type": "number"
            },
            "createdAt": {
              "format": "date-time",
              "type": "string"
            },
            "updatedAt": {
              "format": "date-time",
              "type": "string"
            }
          },
          "required": [
            "id",
            "email",
            "firstName",
            "lastName",
            "phoneNumber",
            "isActive",
            "accessPerms",
            "birthDate",
            "education",
            "currentResidence",
            "job",
            "creatorId",
            "userCode",
            "createdAt",
            "updatedAt"
          ]
        },
        "UserCountsDto": {
          "type": "object",
          "properties": {
            "advisedEstatesCount": {
              "type": "number"
            },
            "ownedEstatesCount": {
              "type": "number"
            },
            "estateRequestsCount": {
              "type": "number"
            }
          },
          "required": [
            "advisedEstatesCount",
            "ownedEstatesCount",
            "estateRequestsCount"
          ]
        },
        "GetUserResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            },
            "data": {
              "$ref": "#/components/schemas/UserDataDto"
            },
            "userCounts": {
              "$ref": "#/components/schemas/UserCountsDto"
            }
          },
          "required": [
            "message",
            "data",
            "userCounts"
          ]
        },
        "UpdateUserProfileDto": {
          "type": "object",
          "properties": {
            "firstName": {
              "type": "string"
            },
            "lastName": {
              "type": "string"
            },
            "birthDate": {
              "type": "string"
            },
            "education": {
              "type": "string"
            },
            "avatar": {
              "type": "string"
            },
            "currentResidence": {
              "type": "string"
            },
            "job": {
              "type": "string"
            },
            "phoneNumber": {
              "type": "string",
              "format": "mobile-phone"
            },
            "email": {
              "type": "string",
              "format": "email"
            },
            "password": {
              "type": "string"
            },
            "code": {
              "type": "string"
            },
            "token": {
              "type": "string"
            }
          }
        },
        "UpdateProfileResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            }
          },
          "required": [
            "message"
          ]
        },
        "UserListItemDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "email": {
              "type": "string"
            },
            "firstName": {
              "type": "string"
            },
            "lastName": {
              "type": "string"
            },
            "phoneNumber": {
              "type": "string"
            },
            "isActive": {
              "type": "boolean"
            },
            "accessPerms": {
              "type": "array",
              "items": {
                "type": "string",
                "enum": [
                  "CREATE_ESTATE",
                  "MANAGE_ESTATE",
                  "ASSIGN_ADVISOR",
                  "EDIT_ESTATE",
                  "GET_ARCHIVE",
                  "GET_ESTATE",
                  "GET_ESTATE_ADDRESS",
                  "GET_ESTATE_OWNERS",
                  "EDIT_USERS",
                  "GET_USER",
                  "CREATE_CAT",
                  "EDIT_CAT",
                  "GET_CAT",
                  "MANAGE_SESSION",
                  "CREATE_SESSION",
                  "GET_SESSION",
                  "SUPER_USER",
                  "USER",
                  "OWNER"
                ]
              }
            },
            "birthDate": {
              "type": "string"
            },
            "education": {
              "type": "string"
            },
            "currentResidence": {
              "type": "string",
              "nullable": true
            },
            "job": {
              "type": "string",
              "nullable": true
            },
            "creatorId": {
              "type": "string",
              "nullable": true
            },
            "userCode": {
              "type": "number"
            },
            "createdAt": {
              "format": "date-time",
              "type": "string"
            },
            "updatedAt": {
              "format": "date-time",
              "type": "string"
            },
            "advisedEstatesCount": {
              "type": "number"
            },
            "ownedEstatesCount": {
              "type": "number"
            },
            "estateRequestsCount": {
              "type": "number"
            }
          },
          "required": [
            "id",
            "email",
            "firstName",
            "lastName",
            "phoneNumber",
            "isActive",
            "accessPerms",
            "birthDate",
            "education",
            "currentResidence",
            "job",
            "creatorId",
            "userCode",
            "createdAt",
            "updatedAt",
            "advisedEstatesCount",
            "ownedEstatesCount",
            "estateRequestsCount"
          ]
        },
        "Pagination": {
          "type": "object",
          "properties": {
            "page": {
              "type": "number"
            },
            "limit": {
              "type": "number"
            },
            "total": {
              "type": "number"
            },
            "totalPages": {
              "type": "number"
            }
          },
          "required": [
            "page",
            "limit",
            "total",
            "totalPages"
          ]
        },
        "UsersListResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            },
            "data": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/UserListItemDto"
              }
            },
            "meta": {
              "$ref": "#/components/schemas/Pagination"
            }
          },
          "required": [
            "message",
            "data",
            "meta"
          ]
        },
        "CategoryPermissionItemDto": {
          "type": "object",
          "properties": {
            "categoryId": {
              "type": "string",
              "format": "uuid"
            },
            "permissions": {
              "type": "array",
              "items": {
                "type": "string",
                "enum": [
                  "CREATE_ESTATE",
                  "MANAGE_ESTATE",
                  "ASSIGN_ADVISOR",
                  "EDIT_ESTATE",
                  "GET_ARCHIVE",
                  "GET_ESTATE",
                  "GET_ESTATE_ADDRESS",
                  "GET_ESTATE_OWNERS",
                  "EDIT_USERS",
                  "GET_USER",
                  "CREATE_CAT",
                  "EDIT_CAT",
                  "GET_CAT",
                  "MANAGE_SESSION",
                  "CREATE_SESSION",
                  "GET_SESSION",
                  "SUPER_USER",
                  "USER",
                  "OWNER"
                ]
              }
            }
          },
          "required": [
            "permissions"
          ]
        },
        "EditPermissionsBodyDto": {
          "type": "object",
          "properties": {
            "items": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/CategoryPermissionItemDto"
              }
            },
            "accessRoleIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          }
        },
        "EditUserProfileDto": {
          "type": "object",
          "properties": {
            "firstName": {
              "type": "string"
            },
            "lastName": {
              "type": "string"
            },
            "phoneNumber": {
              "type": "string"
            },
            "password": {
              "type": "string"
            },
            "email": {
              "type": "string"
            },
            "birthDate": {
              "type": "string"
            },
            "education": {
              "type": "string"
            },
            "avatar": {
              "type": "string"
            },
            "currentResidence": {
              "type": "string"
            },
            "job": {
              "type": "string"
            },
            "role": {
              "type": "array",
              "items": {
                "type": "string",
                "enum": [
                  "OWNER",
                  "SECRETERY",
                  "CUSTOMER",
                  "BUILDER",
                  "CLIENT"
                ]
              }
            }
          }
        },
        "EditUserStatusDto": {
          "type": "object",
          "properties": {
            "isActive": {
              "type": "boolean"
            }
          },
          "required": [
            "isActive"
          ]
        },
        "CreateOwnerDto": {
          "type": "object",
          "properties": {
            "phoneNumber": {
              "type": "string",
              "pattern": "^09\\d{9}$"
            },
            "firstName": {
              "type": "string"
            },
            "lastName": {
              "type": "string"
            }
          },
          "required": [
            "phoneNumber",
            "firstName",
            "lastName"
          ]
        },
        "EditOwnerDto": {
          "type": "object",
          "properties": {
            "phoneNumber": {
              "type": "string",
              "pattern": "^09\\d{9}$"
            },
            "firstName": {
              "type": "string"
            },
            "lastName": {
              "type": "string"
            }
          },
          "required": [
            "phoneNumber",
            "firstName",
            "lastName"
          ]
        },
        "UserOwnershipDto": {
          "type": "object",
          "properties": {
            "estateId": {
              "type": "string"
            },
            "percentage": {
              "type": "number"
            }
          },
          "required": [
            "estateId",
            "percentage"
          ]
        },
        "UserProfileDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "email": {
              "type": "string",
              "nullable": true
            },
            "firstName": {
              "type": "string",
              "nullable": true
            },
            "lastName": {
              "type": "string",
              "nullable": true
            },
            "phoneNumber": {
              "type": "string"
            },
            "isActive": {
              "type": "boolean"
            },
            "accessPerms": {
              "type": "array",
              "items": {
                "type": "string",
                "enum": [
                  "CREATE_ESTATE",
                  "MANAGE_ESTATE",
                  "ASSIGN_ADVISOR",
                  "EDIT_ESTATE",
                  "GET_ARCHIVE",
                  "GET_ESTATE",
                  "GET_ESTATE_ADDRESS",
                  "GET_ESTATE_OWNERS",
                  "EDIT_USERS",
                  "GET_USER",
                  "CREATE_CAT",
                  "EDIT_CAT",
                  "GET_CAT",
                  "MANAGE_SESSION",
                  "CREATE_SESSION",
                  "GET_SESSION",
                  "SUPER_USER",
                  "USER",
                  "OWNER"
                ]
              }
            },
            "birthDate": {
              "type": "string",
              "nullable": true
            },
            "education": {
              "type": "string"
            },
            "currentResidence": {
              "type": "string",
              "nullable": true
            },
            "job": {
              "type": "string",
              "nullable": true
            },
            "ownerships": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/UserOwnershipDto"
              }
            },
            "creatorId": {
              "type": "string",
              "nullable": true
            },
            "userCode": {
              "type": "number"
            },
            "createdAt": {
              "format": "date-time",
              "type": "string"
            },
            "updatedAt": {
              "format": "date-time",
              "type": "string"
            }
          },
          "required": [
            "id",
            "email",
            "firstName",
            "lastName",
            "phoneNumber",
            "isActive",
            "accessPerms",
            "birthDate",
            "education",
            "currentResidence",
            "job",
            "ownerships",
            "creatorId",
            "userCode",
            "createdAt",
            "updatedAt"
          ]
        },
        "EstateFile": {
          "type": "object",
          "properties": {
            "url": {
              "type": "string"
            },
            "type": {
              "type": "string"
            },
            "key": {
              "type": "string"
            },
            "mimeType": {
              "type": "string"
            },
            "file_name": {
              "type": "string"
            }
          },
          "required": [
            "url"
          ]
        },
        "EstateDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "title": {
              "type": "string"
            },
            "address": {
              "type": "string"
            },
            "approximateAddress": {
              "type": "string"
            },
            "metrage": {
              "type": "number"
            },
            "status": {
              "type": "string",
              "enum": [
                "PENDING",
                "PUBLISH"
              ]
            },
            "description": {
              "type": "string",
              "nullable": true
            },
            "note": {
              "type": "string",
              "nullable": true
            },
            "findBy": {
              "type": "string",
              "nullable": true
            },
            "buildYear": {
              "type": "number",
              "nullable": true
            },
            "files": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/EstateFile"
              }
            },
            "percentage": {
              "type": "number",
              "nullable": true
            },
            "archiveStatus": {
              "type": "string",
              "nullable": true,
              "enum": [
                "DELETE",
                "ARCHIVE"
              ]
            },
            "estateGrade": {
              "type": "string",
              "nullable": true,
              "enum": [
                "GOOD",
                "NORMAL",
                "BAD"
              ]
            },
            "adviserId": {
              "type": "string",
              "nullable": true
            },
            "creatorId": {
              "type": "string",
              "nullable": true
            },
            "estateCode": {
              "type": "number"
            },
            "createdAt": {
              "type": "string"
            },
            "updatedAt": {
              "type": "string"
            },
            "ownerIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "referralIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "savedByUserIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "customFields": {
              "type": "array",
              "items": {
                "type": "object"
              }
            },
            "ownerships": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/UserOwnershipDto"
              }
            }
          },
          "required": [
            "id",
            "title",
            "address",
            "approximateAddress",
            "metrage",
            "status",
            "description",
            "note",
            "findBy",
            "buildYear",
            "files",
            "percentage",
            "archiveStatus",
            "estateGrade",
            "adviserId",
            "creatorId",
            "estateCode",
            "createdAt",
            "updatedAt",
            "ownerIds",
            "referralIds",
            "savedByUserIds",
            "customFields",
            "ownerships"
          ]
        },
        "OwnerDetailsData": {
          "type": "object",
          "properties": {
            "user": {
              "$ref": "#/components/schemas/UserProfileDto"
            },
            "estates": {
              "type": "object",
              "properties": {
                "owned": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/EstateDto"
                  }
                }
              },
              "required": [
                "owned"
              ]
            }
          },
          "required": [
            "user",
            "estates"
          ]
        },
        "GetOwnerResponse": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            },
            "data": {
              "$ref": "#/components/schemas/OwnerDetailsData"
            }
          },
          "required": [
            "message",
            "data"
          ]
        },
        "OwnerListItem": {
          "type": "object",
          "properties": {
            "user": {
              "$ref": "#/components/schemas/UserProfileDto"
            },
            "estates": {
              "type": "object",
              "properties": {
                "owned": {
                  "type": "array",
                  "items": {
                    "$ref": "#/components/schemas/EstateDto"
                  }
                },
                "totalOwned": {
                  "type": "number"
                }
              },
              "required": [
                "owned",
                "totalOwned"
              ]
            }
          },
          "required": [
            "user",
            "estates"
          ]
        },
        "GetOwnersListResponse": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            },
            "data": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/OwnerListItem"
              }
            },
            "meta": {
              "$ref": "#/components/schemas/Pagination"
            }
          },
          "required": [
            "message",
            "data",
            "meta"
          ]
        },
        "CreateCustomerDto": {
          "type": "object",
          "properties": {
            "firstName": {
              "type": "string"
            },
            "lastName": {
              "type": "string"
            },
            "phoneNumber": {
              "type": "string"
            },
            "email": {
              "type": "string"
            },
            "birthDate": {
              "type": "string"
            },
            "education": {
              "type": "string"
            },
            "avatar": {
              "type": "string"
            },
            "currentResidence": {
              "type": "string"
            },
            "job": {
              "type": "string"
            },
            "password": {
              "type": "string"
            },
            "role": {
              "type": "array",
              "items": {
                "type": "string",
                "enum": [
                  "OWNER",
                  "SECRETERY",
                  "CUSTOMER",
                  "BUILDER",
                  "CLIENT"
                ]
              }
            },
            "accessRoleIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "items": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/CategoryPermissionItemDto"
              }
            }
          },
          "required": [
            "items"
          ]
        },
        "CustomerListItemDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "email": {
              "type": "string",
              "nullable": true
            },
            "firstName": {
              "type": "string",
              "nullable": true
            },
            "lastName": {
              "type": "string",
              "nullable": true
            },
            "phoneNumber": {
              "type": "string"
            },
            "isActive": {
              "type": "boolean"
            },
            "birthDate": {
              "type": "string",
              "nullable": true
            },
            "education": {
              "type": "string",
              "nullable": true
            },
            "currentResidence": {
              "type": "string",
              "nullable": true
            },
            "job": {
              "type": "string",
              "nullable": true
            },
            "avatar": {
              "type": "string",
              "nullable": true
            },
            "role": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "creatorId": {
              "type": "string",
              "nullable": true
            },
            "userCode": {
              "type": "number"
            },
            "createdAt": {
              "format": "date-time",
              "type": "string"
            },
            "updatedAt": {
              "format": "date-time",
              "type": "string"
            },
            "activeEstateRequestsCount": {
              "type": "number"
            },
            "archivedEstateRequestsCount": {
              "type": "number"
            }
          },
          "required": [
            "id",
            "email",
            "firstName",
            "lastName",
            "phoneNumber",
            "isActive",
            "birthDate",
            "education",
            "currentResidence",
            "job",
            "avatar",
            "role",
            "creatorId",
            "userCode",
            "createdAt",
            "updatedAt",
            "activeEstateRequestsCount",
            "archivedEstateRequestsCount"
          ]
        },
        "GetCustomerListResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            },
            "data": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/CustomerListItemDto"
              }
            },
            "meta": {
              "$ref": "#/components/schemas/Pagination"
            }
          },
          "required": [
            "message",
            "data",
            "meta"
          ]
        },
        "CreatCategoryDto": {
          "type": "object",
          "properties": {
            "name": {
              "type": "string"
            },
            "description": {
              "type": "string"
            },
            "dealType": {
              "enum": [
                "FOR_SALE",
                "FOR_RENT",
                "PARTICIPATION",
                "PRE_SALE"
              ],
              "type": "string"
            },
            "mainCategory": {
              "enum": [
                "RESIDENTIAL",
                "COMMERCIAL",
                "INDUSTRIAL",
                "SERVICE",
                "VILLA"
              ],
              "type": "string"
            },
            "isRegion": {
              "type": "boolean"
            },
            "parentId": {
              "type": "string"
            },
            "level": {
              "type": "number"
            },
            "requestSuspendAfterDays": {
              "type": "number"
            },
            "estateSuspendAfterDays": {
              "type": "number"
            }
          },
          "required": [
            "name",
            "description",
            "dealType",
            "mainCategory",
            "isRegion",
            "parentId",
            "level"
          ]
        },
        "CreateEditDeleteResponseDto": {
          "type": "object",
          "properties": {}
        },
        "CategoryParentDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "name": {
              "type": "string"
            }
          },
          "required": [
            "id",
            "name"
          ]
        },
        "CategoryListItemResponseDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "name": {
              "type": "string"
            },
            "description": {
              "type": "object",
              "nullable": true
            },
            "dealType": {
              "type": "string",
              "enum": [
                "FOR_SALE",
                "FOR_RENT",
                "PARTICIPATION",
                "PRE_SALE"
              ],
              "nullable": true
            },
            "mainCategory": {
              "type": "string",
              "enum": [
                "RESIDENTIAL",
                "COMMERCIAL",
                "INDUSTRIAL",
                "SERVICE",
                "VILLA"
              ],
              "nullable": true
            },
            "isRegion": {
              "type": "boolean"
            },
            "parents": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/CategoryParentDto"
              }
            },
            "children": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/CategoryParentDto"
              }
            },
            "createdAt": {
              "format": "date-time",
              "type": "string"
            },
            "updatedAt": {
              "format": "date-time",
              "type": "string"
            }
          },
          "required": [
            "id",
            "name",
            "description",
            "dealType",
            "mainCategory",
            "isRegion",
            "parents",
            "children",
            "createdAt",
            "updatedAt"
          ]
        },
        "CategoryListResponseDto": {
          "type": "object",
          "properties": {
            "data": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/CategoryListItemResponseDto"
              }
            },
            "total": {
              "type": "number"
            },
            "page": {
              "type": "number"
            },
            "limit": {
              "type": "number"
            },
            "pageCount": {
              "type": "number"
            },
            "items": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "data",
            "total",
            "page",
            "limit",
            "pageCount",
            "items"
          ]
        },
        "SetCategoryDefaultImageDto": {
          "type": "object",
          "properties": {
            "url": {
              "type": "string",
              "nullable": true,
              "description": "The uploaded photo's url; null removes it."
            },
            "sameName": {
              "type": "boolean",
              "description": "Also on every «نوع کاربری» with the same name (one per deal type)."
            }
          },
          "required": [
            "url"
          ]
        },
        "PublicCategoryDto": {
          "type": "object",
          "properties": {
            "description": {
              "type": "string",
              "nullable": true
            },
            "dealType": {
              "nullable": true,
              "enum": [
                "FOR_SALE",
                "FOR_RENT",
                "PARTICIPATION",
                "PRE_SALE"
              ],
              "type": "string"
            },
            "mainCategory": {
              "nullable": true,
              "enum": [
                "RESIDENTIAL",
                "COMMERCIAL",
                "INDUSTRIAL",
                "SERVICE",
                "VILLA"
              ],
              "type": "string"
            },
            "parentIds": {
              "description": "Every ancestor id.",
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "id": {
              "type": "string"
            },
            "name": {
              "type": "string"
            },
            "level": {
              "type": "number"
            },
            "isRegion": {
              "type": "boolean"
            }
          },
          "required": [
            "description",
            "dealType",
            "mainCategory",
            "parentIds",
            "id",
            "name",
            "level",
            "isRegion"
          ]
        },
        "PublicCategoryListResponseDto": {
          "type": "object",
          "properties": {
            "data": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/PublicCategoryDto"
              }
            },
            "message": {
              "type": "string"
            }
          },
          "required": [
            "data",
            "message"
          ]
        },
        "PublicRegionListResponseDto": {
          "type": "object",
          "properties": {
            "data": {
              "description": "Distinct region names, sorted.",
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "message": {
              "type": "string"
            }
          },
          "required": [
            "data",
            "message"
          ]
        },
        "PublicRegionNodeDto": {
          "type": "object",
          "properties": {
            "children": {
              "description": "Sub-regions (may be empty).",
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/PublicRegionNodeDto"
              }
            },
            "name": {
              "type": "string"
            }
          },
          "required": [
            "children",
            "name"
          ]
        },
        "PublicRegionTreeResponseDto": {
          "type": "object",
          "properties": {
            "data": {
              "description": "Top-level regions, sorted, each with its sub-regions.",
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/PublicRegionNodeDto"
              }
            },
            "message": {
              "type": "string"
            }
          },
          "required": [
            "data",
            "message"
          ]
        },
        "Object": {
          "type": "object",
          "properties": {}
        },
        "GetLogListResponseDto": {
          "type": "object",
          "properties": {
            "data": {
              "type": "array",
              "items": {
                "type": "object",
                "properties": {
                  "id": {
                    "type": "string"
                  },
                  "actiontype": {
                    "type": "string"
                  },
                  "entityType": {
                    "type": "string"
                  },
                  "entityId": {
                    "type": "string"
                  },
                  "message": {
                    "type": "string",
                    "nullable": true
                  },
                  "changes": {
                    "type": "object"
                  },
                  "createdAt": {
                    "format": "date-time",
                    "type": "string"
                  },
                  "users": {
                    "type": "array",
                    "items": {
                      "type": "object",
                      "properties": {
                        "id": {
                          "type": "string"
                        },
                        "firstName": {
                          "type": "string"
                        },
                        "lastName": {
                          "type": "string"
                        },
                        "phoneNumber": {
                          "type": "string"
                        }
                      },
                      "required": [
                        "id",
                        "firstName",
                        "lastName",
                        "phoneNumber"
                      ]
                    },
                    "selfRequired": true
                  }
                },
                "required": [
                  "id",
                  "actiontype",
                  "entityType",
                  "entityId",
                  "message",
                  "changes",
                  "createdAt"
                ]
              }
            },
            "meta": {
              "type": "object",
              "properties": {
                "total": {
                  "type": "number"
                },
                "page": {
                  "type": "number"
                },
                "limit": {
                  "type": "number"
                },
                "pageCount": {
                  "type": "number"
                }
              },
              "required": [
                "total",
                "page",
                "limit",
                "pageCount"
              ]
            }
          },
          "required": [
            "data",
            "meta"
          ]
        },
        "GetAllLogNoteListResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string",
              "example": {
                "message": "لیست لاگ‌ها و یادداشت‌ها با موفقیت دریافت شد"
              }
            },
            "data": {
              "example": [
                {
                  "type": "NOTE",
                  "id": "c71cfdf0-0238-4999-b6b7-c38b1621ca3e",
                  "description": "salam",
                  "hashtags": [],
                  "entityType": "ESTATE",
                  "entityId": "a600f980-9d17-41b6-80a8-69765573f612",
                  "userId": "6e239972-d27b-438f-a6fd-247c0647516e",
                  "logId": null,
                  "parentNoteId": null,
                  "createdAt": "2026-06-17T08:15:41.449Z",
                  "updatedAt": "2026-06-17T08:15:41.449Z",
                  "replies": [
                    {
                      "id": "1bbe3a54-72fa-4dfe-ae6c-545bc2c0386e",
                      "description": "xxxxxxx",
                      "hashtags": [],
                      "entityType": "ESTATE",
                      "entityId": "a600f980-9d17-41b6-80a8-69765573f612",
                      "userId": "6e239972-d27b-438f-a6fd-247c0647516e",
                      "logId": null,
                      "parentNoteId": "c71cfdf0-0238-4999-b6b7-c38b1621ca3e",
                      "createdAt": "2026-06-17T08:16:42.602Z",
                      "updatedAt": "2026-06-17T08:16:42.602Z"
                    }
                  ]
                },
                {
                  "type": "LOG",
                  "id": "a600f980-9d17-41b6-80a8-69765573f612",
                  "actiontype": "CREATE",
                  "entityType": "ESTATE",
                  "entityId": "d8d747be-0ff8-4c0c-9b6b-2d977b890717",
                  "message": "ملک جدید ثبت شد",
                  "changes": null,
                  "createdAt": "2026-06-17T08:14:32.149Z",
                  "users": [],
                  "replies": []
                }
              ],
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "meta": {
              "type": "object",
              "properties": {
                "total": {
                  "type": "number"
                },
                "page": {
                  "type": "number"
                },
                "limit": {
                  "type": "number"
                },
                "totalPages": {
                  "type": "number"
                }
              },
              "required": [
                "total",
                "page",
                "limit",
                "totalPages"
              ]
            }
          },
          "required": [
            "message",
            "data",
            "meta"
          ]
        },
        "CreateAccessRoleDto": {
          "type": "object",
          "properties": {
            "name": {
              "type": "string"
            },
            "description": {
              "type": "string"
            },
            "functionalPermission": {
              "type": "array",
              "items": {
                "type": "string",
                "enum": [
                  "CREATE_ESTATE",
                  "MANAGE_ESTATE",
                  "ASSIGN_ADVISOR",
                  "EDIT_ESTATE",
                  "GET_ARCHIVE",
                  "GET_ESTATE",
                  "GET_ESTATE_ADDRESS",
                  "GET_ESTATE_OWNERS",
                  "EDIT_USERS",
                  "GET_USER",
                  "CREATE_CAT",
                  "EDIT_CAT",
                  "GET_CAT",
                  "MANAGE_SESSION",
                  "CREATE_SESSION",
                  "GET_SESSION",
                  "SUPER_USER",
                  "USER",
                  "OWNER"
                ]
              }
            }
          },
          "required": [
            "name",
            "functionalPermission"
          ]
        },
        "AccessRoleResponseDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "name": {
              "type": "string"
            },
            "description": {
              "type": "string",
              "nullable": true
            },
            "functionalPermission": {
              "type": "array",
              "items": {
                "type": "string",
                "enum": [
                  "CREATE_ESTATE",
                  "MANAGE_ESTATE",
                  "ASSIGN_ADVISOR",
                  "EDIT_ESTATE",
                  "GET_ARCHIVE",
                  "GET_ESTATE",
                  "GET_ESTATE_ADDRESS",
                  "GET_ESTATE_OWNERS",
                  "EDIT_USERS",
                  "GET_USER",
                  "CREATE_CAT",
                  "EDIT_CAT",
                  "GET_CAT",
                  "MANAGE_SESSION",
                  "CREATE_SESSION",
                  "GET_SESSION",
                  "SUPER_USER",
                  "USER",
                  "OWNER"
                ]
              }
            },
            "createdAt": {
              "format": "date-time",
              "type": "string"
            },
            "updatedAt": {
              "format": "date-time",
              "type": "string"
            }
          },
          "required": [
            "id",
            "name",
            "description",
            "functionalPermission",
            "createdAt",
            "updatedAt"
          ]
        },
        "CreateAccessRoleResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            },
            "data": {
              "type": "object",
              "properties": {
                "accessRole": {
                  "$ref": "#/components/schemas/AccessRoleResponseDto"
                }
              },
              "required": [
                "accessRole"
              ]
            }
          },
          "required": [
            "message",
            "data"
          ]
        },
        "EditAccessRoleDto": {
          "type": "object",
          "properties": {
            "name": {
              "type": "string"
            },
            "description": {
              "type": "string"
            },
            "functionalPermission": {
              "type": "array",
              "items": {
                "type": "string",
                "enum": [
                  "CREATE_ESTATE",
                  "MANAGE_ESTATE",
                  "ASSIGN_ADVISOR",
                  "EDIT_ESTATE",
                  "GET_ARCHIVE",
                  "GET_ESTATE",
                  "GET_ESTATE_ADDRESS",
                  "GET_ESTATE_OWNERS",
                  "EDIT_USERS",
                  "GET_USER",
                  "CREATE_CAT",
                  "EDIT_CAT",
                  "GET_CAT",
                  "MANAGE_SESSION",
                  "CREATE_SESSION",
                  "GET_SESSION",
                  "SUPER_USER",
                  "USER",
                  "OWNER"
                ]
              }
            }
          }
        },
        "GetAccessRoleListResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            },
            "data": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/AccessRoleResponseDto"
              }
            },
            "meta": {
              "type": "object",
              "properties": {
                "total": {
                  "type": "number"
                },
                "page": {
                  "type": "number"
                },
                "limit": {
                  "type": "number"
                },
                "totalPages": {
                  "type": "number"
                }
              },
              "required": [
                "total",
                "page",
                "limit",
                "totalPages"
              ]
            }
          },
          "required": [
            "message",
            "data",
            "meta"
          ]
        },
        "EstateOwnerInputDto": {
          "type": "object",
          "properties": {
            "userId": {
              "type": "string"
            },
            "percentage": {
              "type": "number",
              "minimum": 1,
              "maximum": 100
            }
          },
          "required": [
            "userId",
            "percentage"
          ]
        },
        "CustomFieldInputDto": {
          "type": "object",
          "properties": {
            "propertyId": {
              "type": "string"
            },
            "value": {
              "type": "object"
            },
            "isPublic": {
              "type": "boolean"
            }
          },
          "required": [
            "propertyId",
            "value",
            "isPublic"
          ]
        },
        "CreateEstateDto": {
          "type": "object",
          "properties": {
            "title": {
              "type": "string"
            },
            "address": {
              "type": "string"
            },
            "approximateAddress": {
              "type": "string"
            },
            "metrage": {
              "type": "number"
            },
            "owners": {
              "minItems": 1,
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/EstateOwnerInputDto"
              }
            },
            "status": {
              "type": "string",
              "enum": [
                "PENDING",
                "PUBLISH"
              ]
            },
            "description": {
              "type": "string"
            },
            "note": {
              "type": "string"
            },
            "findBy": {
              "type": "string"
            },
            "buildYear": {
              "type": "number"
            },
            "files": {
              "type": "object"
            },
            "percentage": {
              "type": "number"
            },
            "archiveStatus": {
              "type": "string",
              "enum": [
                "DELETE",
                "ARCHIVE"
              ]
            },
            "estateGrade": {
              "type": "string",
              "enum": [
                "GOOD",
                "NORMAL",
                "BAD"
              ]
            },
            "isExchangeable": {
              "type": "boolean"
            },
            "exchangeDescription": {
              "type": "string"
            },
            "adviserIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "referralIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "savedByUserIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "categoryId": {
              "type": "string"
            },
            "floor": {
              "type": "string"
            },
            "roomCount": {
              "type": "number"
            },
            "unitCount": {
              "type": "number"
            },
            "floorCount": {
              "type": "number"
            },
            "floorUnitCount": {
              "type": "number"
            },
            "parkingCount": {
              "type": "number"
            },
            "location": {
              "type": "object"
            },
            "direction": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "totalPrice": {
              "format": "int64",
              "type": "integer"
            },
            "rahnPrice": {
              "format": "int64",
              "type": "integer"
            },
            "ejarePrice": {
              "format": "int64",
              "type": "integer"
            },
            "metragePrice": {
              "format": "int64",
              "type": "integer"
            },
            "customFields": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/CustomFieldInputDto"
              }
            },
            "labelIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "sendSms": {
              "type": "boolean"
            },
            "sendEvaluationSms": {
              "type": "boolean"
            },
            "leadId": {
              "type": "string"
            }
          },
          "required": [
            "title",
            "address",
            "approximateAddress",
            "metrage",
            "owners",
            "categoryId"
          ]
        },
        "TransferItemDto": {
          "type": "object",
          "properties": {
            "advisorId": {
              "type": "string"
            },
            "estateIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "advisorId",
            "estateIds"
          ]
        },
        "TransferEstateAdvisorDto": {
          "type": "object",
          "properties": {
            "advisorId": {
              "type": "string"
            },
            "transfers": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/TransferItemDto"
              }
            }
          },
          "required": [
            "advisorId",
            "transfers"
          ]
        },
        "EditCustomFieldInputDto": {
          "type": "object",
          "properties": {
            "propertyId": {
              "type": "string"
            },
            "value": {
              "type": "object"
            },
            "isPublic": {
              "type": "boolean"
            }
          },
          "required": [
            "propertyId",
            "value",
            "isPublic"
          ]
        },
        "EditEstateDto": {
          "type": "object",
          "properties": {
            "title": {
              "type": "string"
            },
            "metrage": {
              "type": "number"
            },
            "address": {
              "type": "string"
            },
            "approximateAddress": {
              "type": "string"
            },
            "description": {
              "type": "string"
            },
            "note": {
              "type": "string"
            },
            "findBy": {
              "type": "string"
            },
            "buildYear": {
              "type": "number"
            },
            "files": {
              "type": "object"
            },
            "percentage": {
              "type": "number"
            },
            "status": {
              "type": "string",
              "enum": [
                "PENDING",
                "PUBLISH"
              ]
            },
            "archiveStatus": {
              "type": "string",
              "enum": [
                "DELETE",
                "ARCHIVE"
              ]
            },
            "estateGrade": {
              "type": "string",
              "nullable": true,
              "enum": [
                "GOOD",
                "NORMAL",
                "BAD"
              ]
            },
            "isExchangeable": {
              "type": "boolean"
            },
            "exchangeDescription": {
              "type": "string"
            },
            "categoryId": {
              "type": "string",
              "format": "uuid"
            },
            "adviserIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "floor": {
              "type": "string"
            },
            "roomCount": {
              "type": "number"
            },
            "unitCount": {
              "type": "number"
            },
            "floorCount": {
              "type": "number"
            },
            "floorUnitCount": {
              "type": "number"
            },
            "parkingCount": {
              "type": "number"
            },
            "location": {
              "type": "object"
            },
            "direction": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "totalPrice": {
              "type": "object"
            },
            "rahnPrice": {
              "type": "object"
            },
            "ejarePrice": {
              "type": "object"
            },
            "metragePrice": {
              "type": "object"
            },
            "owners": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/EstateOwnerInputDto"
              }
            },
            "referralIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "savedByUserIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "customFields": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/EditCustomFieldInputDto"
              }
            },
            "labelIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "sendEvaluationSms": {
              "type": "boolean"
            }
          }
        },
        "EditEstateGradeDto": {
          "type": "object",
          "properties": {
            "estateGrade": {
              "type": "string",
              "nullable": true,
              "enum": [
                "GOOD",
                "NORMAL",
                "BAD"
              ]
            }
          },
          "required": [
            "estateGrade"
          ]
        },
        "CustomFieldResponseDto": {
          "type": "object",
          "properties": {
            "propertyId": {
              "type": "string"
            },
            "value": {
              "type": "object"
            },
            "property": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string"
                },
                "name": {
                  "type": "string"
                },
                "key": {
                  "type": "string"
                },
                "type": {
                  "enum": [
                    "STRING",
                    "TEXT",
                    "NUMBER",
                    "BOOLEAN",
                    "DATE",
                    "SELECT",
                    "MULTI_SELECT"
                  ],
                  "type": "string"
                },
                "options": {
                  "type": "object"
                },
                "icon": {
                  "type": "string"
                },
                "createdAt": {
                  "format": "date-time",
                  "type": "string"
                },
                "updatedAt": {
                  "format": "date-time",
                  "type": "string"
                }
              },
              "required": [
                "id",
                "name",
                "key",
                "type",
                "options",
                "icon",
                "createdAt",
                "updatedAt"
              ]
            }
          },
          "required": [
            "propertyId",
            "value",
            "property"
          ]
        },
        "CategoryRelationDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "dealType": {
              "type": "string"
            },
            "mainCategory": {
              "type": "string"
            },
            "name": {
              "type": "string"
            },
            "description": {
              "type": "string",
              "nullable": true
            },
            "isRegion": {
              "type": "boolean"
            },
            "createdAt": {
              "format": "date-time",
              "type": "string"
            },
            "updatedAt": {
              "format": "date-time",
              "type": "string"
            }
          },
          "required": [
            "id",
            "dealType",
            "mainCategory",
            "name",
            "description",
            "isRegion",
            "createdAt",
            "updatedAt"
          ]
        },
        "UserBaseDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "firstName": {
              "type": "string"
            },
            "lastName": {
              "type": "string"
            },
            "phoneNumber": {
              "type": "string"
            },
            "avatar": {
              "type": "string",
              "nullable": true
            },
            "userCode": {
              "type": "number"
            },
            "ownershipPercentage": {
              "type": "number"
            }
          },
          "required": [
            "id",
            "firstName",
            "lastName"
          ]
        },
        "EstateRelationsDto": {
          "type": "object",
          "properties": {
            "category": {
              "$ref": "#/components/schemas/CategoryRelationDto"
            },
            "advisers": {
              "nullable": true,
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/UserBaseDto"
              }
            },
            "creator": {
              "nullable": true,
              "type": "object",
              "allOf": [
                {
                  "$ref": "#/components/schemas/UserBaseDto"
                }
              ]
            },
            "owners": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/UserBaseDto"
              }
            },
            "referrals": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/UserBaseDto"
              }
            },
            "savedByUsers": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/UserBaseDto"
              }
            }
          },
          "required": [
            "category",
            "advisers",
            "creator",
            "owners",
            "referrals",
            "savedByUsers"
          ]
        },
        "EstateDetailsDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "title": {
              "type": "string"
            },
            "address": {
              "type": "string"
            },
            "approximateAddress": {
              "type": "string"
            },
            "metrage": {
              "type": "number"
            },
            "status": {
              "type": "string",
              "enum": [
                "PENDING",
                "PUBLISH"
              ]
            },
            "description": {
              "type": "string",
              "nullable": true
            },
            "note": {
              "type": "string",
              "nullable": true
            },
            "findBy": {
              "type": "string",
              "nullable": true
            },
            "buildYear": {
              "type": "number",
              "nullable": true
            },
            "files": {
              "nullable": true,
              "type": "array",
              "items": {
                "type": "object"
              }
            },
            "percentage": {
              "type": "number",
              "nullable": true
            },
            "archiveStatus": {
              "type": "string",
              "nullable": true,
              "enum": [
                "DELETE",
                "ARCHIVE"
              ]
            },
            "estateGrade": {
              "type": "string",
              "nullable": true,
              "enum": [
                "GOOD",
                "NORMAL",
                "BAD"
              ]
            },
            "isExchangeable": {
              "type": "boolean",
              "nullable": true
            },
            "exchangeDescription": {
              "type": "string",
              "nullable": true
            },
            "adviserIds": {
              "nullable": true,
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "creatorId": {
              "type": "string",
              "nullable": true
            },
            "categoryId": {
              "type": "string",
              "nullable": true
            },
            "estateCode": {
              "type": "number"
            },
            "floor": {
              "type": "string",
              "nullable": true
            },
            "roomCount": {
              "type": "number",
              "nullable": true
            },
            "unitCount": {
              "type": "number",
              "nullable": true
            },
            "floorCount": {
              "type": "number",
              "nullable": true
            },
            "floorUnitCount": {
              "type": "number",
              "nullable": true
            },
            "parkingCount": {
              "type": "number",
              "nullable": true
            },
            "totalPrice": {
              "type": "string",
              "nullable": true
            },
            "rahnPrice": {
              "type": "string",
              "nullable": true
            },
            "ejarePrice": {
              "type": "string",
              "nullable": true
            },
            "metragePrice": {
              "type": "string",
              "nullable": true
            },
            "location": {
              "type": "object"
            },
            "direction": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "createdAt": {
              "format": "date-time",
              "type": "string"
            },
            "updatedAt": {
              "format": "date-time",
              "type": "string"
            },
            "ownerIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "referralIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "savedByUserIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "customFields": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/CustomFieldResponseDto"
              }
            },
            "ownerships": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/UserOwnershipDto"
              }
            },
            "relations": {
              "$ref": "#/components/schemas/EstateRelationsDto"
            },
            "allParents": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/CategoryParentDto"
              }
            }
          },
          "required": [
            "id",
            "title",
            "approximateAddress",
            "metrage",
            "status",
            "description",
            "note",
            "findBy",
            "buildYear",
            "files",
            "percentage",
            "archiveStatus",
            "estateGrade",
            "isExchangeable",
            "exchangeDescription",
            "adviserIds",
            "creatorId",
            "categoryId",
            "estateCode",
            "floor",
            "roomCount",
            "unitCount",
            "floorCount",
            "floorUnitCount",
            "parkingCount",
            "totalPrice",
            "rahnPrice",
            "ejarePrice",
            "metragePrice",
            "location",
            "direction",
            "createdAt",
            "updatedAt",
            "ownerIds",
            "referralIds",
            "savedByUserIds",
            "customFields",
            "ownerships",
            "relations",
            "allParents"
          ]
        },
        "EstateResponseContentDto": {
          "type": "object",
          "properties": {
            "estate": {
              "$ref": "#/components/schemas/EstateDetailsDto"
            }
          },
          "required": [
            "estate"
          ]
        },
        "GetEstateResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            },
            "data": {
              "$ref": "#/components/schemas/EstateResponseContentDto"
            }
          },
          "required": [
            "message",
            "data"
          ]
        },
        "GetEstateListResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            },
            "data": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/EstateDetailsDto"
              }
            },
            "counts": {
              "type": "object",
              "properties": {
                "all": {
                  "type": "number"
                },
                "asAdviser": {
                  "type": "number"
                },
                "asCreator": {
                  "type": "number"
                },
                "asReferral": {
                  "type": "number"
                },
                "asOwner": {
                  "type": "number"
                },
                "asSaved": {
                  "type": "number"
                }
              },
              "required": [
                "all",
                "asAdviser",
                "asCreator",
                "asReferral",
                "asOwner",
                "asSaved"
              ]
            },
            "meta": {
              "$ref": "#/components/schemas/Pagination"
            }
          },
          "required": [
            "message",
            "data",
            "counts",
            "meta"
          ]
        },
        "SaveEstateResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            },
            "data": {
              "type": "object",
              "properties": {
                "isSaved": {
                  "type": "boolean"
                }
              },
              "required": [
                "isSaved"
              ]
            }
          },
          "required": [
            "message",
            "data"
          ]
        },
        "ToggleEstateStatusDto": {
          "type": "object",
          "properties": {
            "status": {
              "type": "string",
              "enum": [
                "PENDING",
                "PUBLISH"
              ]
            }
          },
          "required": [
            "status"
          ]
        },
        "ChangeEstateArchiveStatusDto": {
          "type": "object",
          "properties": {
            "status": {
              "type": "string",
              "enum": [
                "ACTIVE",
                "ARCHIVE",
                "DELETE"
              ]
            },
            "archiveReason": {
              "type": "string",
              "enum": [
                "RESERVED",
                "SOLD",
                "RENTED",
                "PURCHASED",
                "CANCELLED",
                "WAITING",
                "ELSEWHERE"
              ]
            },
            "archiveDescription": {
              "type": "string"
            }
          },
          "required": [
            "status"
          ]
        },
        "EstatePinDto": {
          "type": "object",
          "properties": {}
        },
        "PublicLocationDto": {
          "type": "object",
          "properties": {
            "lat": {
              "type": "number"
            },
            "lng": {
              "type": "number"
            }
          },
          "required": [
            "lat",
            "lng"
          ]
        },
        "PublicCategoryBaseDto": {
          "type": "object",
          "properties": {
            "dealType": {
              "nullable": true,
              "enum": [
                "FOR_SALE",
                "FOR_RENT",
                "PARTICIPATION",
                "PRE_SALE"
              ],
              "type": "string"
            },
            "mainCategory": {
              "nullable": true,
              "enum": [
                "RESIDENTIAL",
                "COMMERCIAL",
                "INDUSTRIAL",
                "SERVICE",
                "VILLA"
              ],
              "type": "string"
            },
            "id": {
              "type": "string"
            },
            "name": {
              "type": "string"
            },
            "level": {
              "type": "number"
            },
            "isRegion": {
              "type": "boolean"
            }
          },
          "required": [
            "dealType",
            "mainCategory",
            "id",
            "name",
            "level",
            "isRegion"
          ]
        },
        "PublicEstateCategoryDto": {
          "type": "object",
          "properties": {
            "dealType": {
              "nullable": true,
              "enum": [
                "FOR_SALE",
                "FOR_RENT",
                "PARTICIPATION",
                "PRE_SALE"
              ],
              "type": "string"
            },
            "mainCategory": {
              "nullable": true,
              "enum": [
                "RESIDENTIAL",
                "COMMERCIAL",
                "INDUSTRIAL",
                "SERVICE",
                "VILLA"
              ],
              "type": "string"
            },
            "parents": {
              "description": "Every ancestor, root (deal type) first.",
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/PublicCategoryBaseDto"
              }
            },
            "id": {
              "type": "string"
            },
            "name": {
              "type": "string"
            },
            "level": {
              "type": "number"
            },
            "isRegion": {
              "type": "boolean"
            }
          },
          "required": [
            "dealType",
            "mainCategory",
            "parents",
            "id",
            "name",
            "level",
            "isRegion"
          ]
        },
        "PublicPropertyDto": {
          "type": "object",
          "properties": {
            "options": {
              "type": "object",
              "nullable": true
            },
            "icon": {
              "type": "string",
              "nullable": true
            },
            "group": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string"
                },
                "name": {
                  "type": "string"
                }
              },
              "required": [
                "id",
                "name"
              ]
            },
            "id": {
              "type": "string"
            },
            "name": {
              "type": "string"
            },
            "key": {
              "type": "string"
            },
            "type": {
              "type": "string"
            }
          },
          "required": [
            "options",
            "icon",
            "group",
            "id",
            "name",
            "key",
            "type"
          ]
        },
        "PublicEstateCustomFieldDto": {
          "type": "object",
          "properties": {
            "value": {
              "type": "object",
              "nullable": true
            },
            "propertyId": {
              "type": "string"
            },
            "property": {
              "$ref": "#/components/schemas/PublicPropertyDto"
            }
          },
          "required": [
            "value",
            "propertyId",
            "property"
          ]
        },
        "PublicEstateAdviserDto": {
          "type": "object",
          "properties": {
            "userCode": {
              "type": "number",
              "description": "Short code: the site's /a/{code} page"
            },
            "firstName": {
              "type": "string",
              "nullable": true
            },
            "lastName": {
              "type": "string",
              "nullable": true
            },
            "avatar": {
              "type": "string",
              "nullable": true
            },
            "id": {
              "type": "string"
            },
            "phoneNumber": {
              "type": "string"
            }
          },
          "required": [
            "userCode",
            "firstName",
            "lastName",
            "avatar",
            "id",
            "phoneNumber"
          ]
        },
        "PublicEstateDto": {
          "type": "object",
          "properties": {
            "description": {
              "type": "string",
              "nullable": true
            },
            "buildYear": {
              "type": "number",
              "nullable": true
            },
            "floor": {
              "type": "string",
              "nullable": true
            },
            "roomCount": {
              "type": "number",
              "nullable": true
            },
            "unitCount": {
              "type": "number",
              "nullable": true
            },
            "floorCount": {
              "type": "number",
              "nullable": true
            },
            "floorUnitCount": {
              "type": "number",
              "nullable": true
            },
            "parkingCount": {
              "type": "number",
              "nullable": true
            },
            "totalPrice": {
              "type": "string",
              "nullable": true,
              "description": "BigInt, sent as a string"
            },
            "rahnPrice": {
              "type": "string",
              "nullable": true,
              "description": "BigInt, sent as a string"
            },
            "ejarePrice": {
              "type": "string",
              "nullable": true,
              "description": "BigInt, sent as a string"
            },
            "metragePrice": {
              "type": "string",
              "nullable": true,
              "description": "BigInt, sent as a string"
            },
            "isExchangeable": {
              "type": "boolean",
              "nullable": true
            },
            "exchangeDescription": {
              "type": "string",
              "nullable": true
            },
            "files": {
              "type": "object",
              "nullable": true
            },
            "defaultImage": {
              "type": "string",
              "nullable": true,
              "description": "The «نوع کاربری» photo, for a file without its own."
            },
            "location": {
              "nullable": true,
              "description": "Rounded to ~110 m — never the exact position.",
              "type": "object",
              "allOf": [
                {
                  "$ref": "#/components/schemas/PublicLocationDto"
                }
              ]
            },
            "category": {
              "nullable": true,
              "type": "object",
              "allOf": [
                {
                  "$ref": "#/components/schemas/PublicEstateCategoryDto"
                }
              ]
            },
            "customFields": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/PublicEstateCustomFieldDto"
              }
            },
            "advisers": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/PublicEstateAdviserDto"
              }
            },
            "id": {
              "type": "string"
            },
            "estateCode": {
              "type": "number"
            },
            "title": {
              "type": "string"
            },
            "approximateAddress": {
              "type": "string"
            },
            "metrage": {
              "type": "number"
            },
            "direction": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "createdAt": {
              "format": "date-time",
              "type": "string"
            },
            "updatedAt": {
              "format": "date-time",
              "type": "string"
            }
          },
          "required": [
            "description",
            "buildYear",
            "floor",
            "roomCount",
            "unitCount",
            "floorCount",
            "floorUnitCount",
            "parkingCount",
            "totalPrice",
            "rahnPrice",
            "ejarePrice",
            "metragePrice",
            "isExchangeable",
            "exchangeDescription",
            "files",
            "defaultImage",
            "location",
            "category",
            "customFields",
            "advisers",
            "id",
            "estateCode",
            "title",
            "approximateAddress",
            "metrage",
            "direction",
            "createdAt",
            "updatedAt"
          ]
        },
        "PublicEstateListResponseDto": {
          "type": "object",
          "properties": {
            "data": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/PublicEstateDto"
              }
            },
            "message": {
              "type": "string"
            },
            "meta": {
              "$ref": "#/components/schemas/Pagination"
            }
          },
          "required": [
            "data",
            "message",
            "meta"
          ]
        },
        "PublicEstatesResponseDto": {
          "type": "object",
          "properties": {
            "data": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/PublicEstateDto"
              }
            },
            "message": {
              "type": "string"
            }
          },
          "required": [
            "data",
            "message"
          ]
        },
        "PublicEstateResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            },
            "data": {
              "$ref": "#/components/schemas/PublicEstateDto"
            }
          },
          "required": [
            "message",
            "data"
          ]
        },
        "CreatePropertyDto": {
          "type": "object",
          "properties": {
            "name": {
              "type": "string"
            },
            "key": {
              "type": "string"
            },
            "type": {
              "type": "string",
              "enum": [
                "STRING",
                "TEXT",
                "NUMBER",
                "BOOLEAN",
                "DATE",
                "SELECT",
                "MULTI_SELECT"
              ]
            },
            "icon": {
              "type": "string"
            },
            "options": {
              "type": "object",
              "nullable": true
            },
            "categoryIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "groupId": {
              "type": "string",
              "format": "uuid"
            },
            "isFilterable": {
              "type": "boolean"
            }
          },
          "required": [
            "name",
            "key",
            "type"
          ]
        },
        "EditPropertyDto": {
          "type": "object",
          "properties": {
            "name": {
              "type": "string"
            },
            "type": {
              "type": "string",
              "enum": [
                "STRING",
                "TEXT",
                "NUMBER",
                "BOOLEAN",
                "DATE",
                "SELECT",
                "MULTI_SELECT"
              ]
            },
            "icon": {
              "type": "string"
            },
            "options": {
              "type": "object"
            },
            "categoryIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "isFilterable": {
              "type": "boolean"
            }
          }
        },
        "GetPropertyResponseDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "name": {
              "type": "string"
            },
            "key": {
              "type": "string"
            },
            "type": {
              "enum": [
                "STRING",
                "TEXT",
                "NUMBER",
                "BOOLEAN",
                "DATE",
                "SELECT",
                "MULTI_SELECT"
              ],
              "type": "string"
            },
            "options": {
              "type": "object"
            },
            "isDefault": {
              "type": "boolean"
            },
            "categories": {
              "type": "array",
              "items": {
                "type": "object"
              }
            },
            "createdAt": {
              "format": "date-time",
              "type": "string"
            },
            "updatedAt": {
              "format": "date-time",
              "type": "string"
            }
          },
          "required": [
            "id",
            "name",
            "key",
            "type",
            "options",
            "isDefault",
            "categories",
            "createdAt",
            "updatedAt"
          ]
        },
        "GetPropertyListResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            },
            "data": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/GetPropertyResponseDto"
              }
            },
            "meta": {
              "$ref": "#/components/schemas/Pagination"
            }
          },
          "required": [
            "message",
            "data",
            "meta"
          ]
        },
        "CreatePropertyGroupDto": {
          "type": "object",
          "properties": {
            "name": {
              "type": "string"
            },
            "propertyIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "name"
          ]
        },
        "EditPropertyGroupDto": {
          "type": "object",
          "properties": {
            "name": {
              "type": "string"
            },
            "propertyIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "name"
          ]
        },
        "PropertyInGroupDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "name": {
              "type": "string"
            },
            "key": {
              "type": "string"
            },
            "type": {
              "type": "string",
              "enum": [
                "STRING",
                "TEXT",
                "NUMBER",
                "BOOLEAN",
                "DATE",
                "SELECT",
                "MULTI_SELECT"
              ]
            },
            "icon": {
              "type": "string"
            },
            "options": {
              "type": "object"
            },
            "isDefault": {
              "type": "boolean"
            },
            "propertyGroupId": {
              "type": "string"
            },
            "categoryIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "categories": {
              "type": "array",
              "items": {
                "type": "object"
              }
            },
            "createdAt": {
              "format": "date-time",
              "type": "string"
            },
            "updatedAt": {
              "format": "date-time",
              "type": "string"
            }
          },
          "required": [
            "id",
            "name",
            "key",
            "type",
            "icon",
            "options",
            "isDefault",
            "propertyGroupId",
            "categoryIds",
            "categories",
            "createdAt",
            "updatedAt"
          ]
        },
        "GetPropertyGroupResponseDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "name": {
              "type": "string"
            },
            "properties": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/PropertyInGroupDto"
              }
            },
            "createdAt": {
              "format": "date-time",
              "type": "string"
            },
            "updatedAt": {
              "format": "date-time",
              "type": "string"
            }
          },
          "required": [
            "id",
            "name",
            "createdAt",
            "updatedAt"
          ]
        },
        "GetPropertyGroupListResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            },
            "data": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/GetPropertyGroupResponseDto"
              }
            },
            "meta": {
              "$ref": "#/components/schemas/Pagination"
            }
          },
          "required": [
            "message",
            "data",
            "meta"
          ]
        },
        "PublicFilterablePropertyDto": {
          "type": "object",
          "properties": {
            "type": {
              "type": "string",
              "description": "NUMBER | DATE | BOOLEAN | STRING | TEXT | SELECT | MULTI_SELECT"
            },
            "options": {
              "type": "object",
              "nullable": true
            },
            "icon": {
              "type": "string",
              "nullable": true
            },
            "id": {
              "type": "string"
            },
            "name": {
              "type": "string"
            },
            "key": {
              "type": "string"
            },
            "categoryIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "type",
            "options",
            "icon",
            "id",
            "name",
            "key",
            "categoryIds"
          ]
        },
        "PublicFilterablePropertyListResponseDto": {
          "type": "object",
          "properties": {
            "data": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/PublicFilterablePropertyDto"
              }
            },
            "message": {
              "type": "string"
            }
          },
          "required": [
            "data",
            "message"
          ]
        },
        "CreateTemplateDto": {
          "type": "object",
          "properties": {
            "categoryId": {
              "type": "string"
            },
            "structure": {
              "type": "object"
            }
          },
          "required": [
            "categoryId",
            "structure"
          ]
        },
        "EditTemplateDto": {
          "type": "object",
          "properties": {
            "categoryId": {
              "type": "string"
            },
            "structure": {
              "type": "object"
            }
          }
        },
        "GetTemplateResponseDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "categoryId": {
              "type": "string"
            },
            "structure": {
              "type": "object"
            },
            "createdAt": {
              "format": "date-time",
              "type": "string"
            },
            "updatedAt": {
              "format": "date-time",
              "type": "string"
            }
          },
          "required": [
            "id",
            "categoryId",
            "structure",
            "createdAt",
            "updatedAt"
          ]
        },
        "CreateNoteDto": {
          "type": "object",
          "properties": {
            "description": {
              "type": "string"
            },
            "entityType": {
              "type": "string",
              "enum": [
                "ESTATE",
                "CATEGORY",
                "USER",
                "CLIENT_ESTATE_REQUEST",
                "LEAD"
              ]
            },
            "entityId": {
              "type": "string",
              "format": "uuid"
            },
            "logId": {
              "type": "string",
              "format": "uuid"
            },
            "parentNoteId": {
              "type": "string",
              "format": "uuid"
            },
            "hashtags": {
              "uniqueItems": true,
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "mentionIds": {
              "description": "Staff named with «@» (idea 71): each gets a bell.",
              "uniqueItems": true,
              "type": "array",
              "items": {
                "type": "string",
                "format": "uuid"
              }
            }
          },
          "required": [
            "description",
            "entityType",
            "entityId"
          ]
        },
        "CreateNoteResponseDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "example": "1047c056-fe4c-4d4f-a245-cd15d54e7855"
            },
            "description": {
              "type": "string",
              "example": "xodafez"
            },
            "hashtags": {
              "example": [],
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "entityType": {
              "type": "string",
              "example": "ESTATE"
            },
            "entityId": {
              "type": "string",
              "example": "b4ca45ab-708d-4283-8a71-f9a8da5c1e26"
            },
            "userId": {
              "type": "string",
              "example": "98b1fde5-ac1d-4247-8e89-8048b7401501"
            },
            "logId": {
              "type": "string",
              "nullable": true,
              "example": "4b134a00-15aa-408c-b2db-0aa72b8ae962"
            },
            "parentNoteId": {
              "type": "string",
              "nullable": true,
              "example": null
            },
            "createdAt": {
              "format": "date-time",
              "type": "string"
            },
            "updatedAt": {
              "format": "date-time",
              "type": "string"
            }
          },
          "required": [
            "id",
            "description",
            "hashtags",
            "entityType",
            "entityId",
            "userId",
            "createdAt",
            "updatedAt"
          ]
        },
        "EditNoteDto": {
          "type": "object",
          "properties": {
            "description": {
              "type": "string",
              "example": "متن جدید نوت"
            },
            "hashtags": {
              "uniqueItems": true,
              "example": [
                "فوری",
                "بررسی"
              ],
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          }
        },
        "CreateHashtagDto": {
          "type": "object",
          "properties": {
            "userId": {
              "type": "string"
            },
            "hashtags": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "userId",
            "hashtags"
          ]
        },
        "HashtagItemDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "title": {
              "type": "string"
            },
            "createdAt": {
              "format": "date-time",
              "type": "string"
            },
            "updatedAt": {
              "format": "date-time",
              "type": "string"
            }
          },
          "required": [
            "id",
            "title"
          ]
        },
        "GetHashtagsResponseDto": {
          "type": "object",
          "properties": {
            "data": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/HashtagItemDto"
              }
            },
            "total": {
              "type": "number"
            }
          },
          "required": [
            "data",
            "total"
          ]
        },
        "EditHashtagDto": {
          "type": "object",
          "properties": {
            "title": {
              "type": "string",
              "minLength": 1,
              "example": "فوری"
            }
          },
          "required": [
            "title"
          ]
        },
        "EditHashtagResponseDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "title": {
              "type": "string"
            },
            "createdAt": {
              "format": "date-time",
              "type": "string"
            },
            "updatedAt": {
              "format": "date-time",
              "type": "string"
            }
          },
          "required": [
            "id",
            "title",
            "createdAt",
            "updatedAt"
          ]
        },
        "getNotificationListResponse": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            },
            "data": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string"
                },
                "userId": {
                  "type": "string"
                },
                "title": {
                  "type": "string"
                },
                "description": {
                  "type": "string"
                },
                "read": {
                  "type": "boolean"
                },
                "estateId": {
                  "type": "string"
                },
                "customerId": {
                  "type": "string"
                },
                "meetingId": {
                  "type": "string"
                },
                "link": {
                  "type": "string",
                  "nullable": true
                },
                "createdAt": {
                  "format": "date-time",
                  "type": "string"
                },
                "updatedAt": {
                  "format": "date-time",
                  "type": "string"
                }
              },
              "required": [
                "id",
                "userId",
                "title",
                "description",
                "read",
                "estateId",
                "customerId",
                "meetingId",
                "link",
                "createdAt",
                "updatedAt"
              ]
            },
            "meta": {
              "$ref": "#/components/schemas/Pagination"
            }
          },
          "required": [
            "message",
            "data",
            "meta"
          ]
        },
        "getNotificationCountResponse": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            },
            "count": {
              "type": "number"
            }
          },
          "required": [
            "message",
            "count"
          ]
        },
        "UpdateNotificationStatusDto": {
          "type": "object",
          "properties": {
            "read": {
              "type": "boolean"
            },
            "notificationIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "read"
          ]
        },
        "CreateLabelDto": {
          "type": "object",
          "properties": {
            "title": {
              "type": "string"
            }
          },
          "required": [
            "title"
          ]
        },
        "LabelResponseDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "title": {
              "type": "string"
            },
            "createdAt": {
              "format": "date-time",
              "type": "string"
            },
            "updatedAt": {
              "format": "date-time",
              "type": "string"
            }
          },
          "required": [
            "id",
            "title",
            "createdAt",
            "updatedAt"
          ]
        },
        "CreateLabelResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            },
            "data": {
              "type": "object",
              "properties": {
                "label": {
                  "$ref": "#/components/schemas/LabelResponseDto"
                }
              },
              "required": [
                "label"
              ]
            }
          },
          "required": [
            "message",
            "data"
          ]
        },
        "EditLabelDto": {
          "type": "object",
          "properties": {
            "title": {
              "type": "string"
            }
          }
        },
        "GetLabelResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            },
            "data": {
              "type": "object",
              "properties": {
                "label": {
                  "$ref": "#/components/schemas/LabelResponseDto"
                }
              },
              "required": [
                "label"
              ]
            }
          },
          "required": [
            "message",
            "data"
          ]
        },
        "GetLabelListResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            },
            "data": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/LabelResponseDto"
              }
            },
            "meta": {
              "type": "object",
              "properties": {
                "total": {
                  "type": "number"
                },
                "page": {
                  "type": "number"
                },
                "limit": {
                  "type": "number"
                },
                "pageCount": {
                  "type": "number"
                }
              },
              "required": [
                "total",
                "page",
                "limit",
                "pageCount"
              ]
            }
          },
          "required": [
            "message",
            "data",
            "meta"
          ]
        },
        "UploadChunkResponseDto": {
          "type": "object",
          "properties": {
            "uploadId": {
              "type": "string"
            },
            "key": {
              "type": "string"
            },
            "done": {
              "type": "boolean"
            },
            "url": {
              "type": "string"
            },
            "processing": {
              "type": "boolean"
            },
            "processingJobId": {
              "type": "string"
            }
          },
          "required": [
            "uploadId",
            "key",
            "done",
            "url"
          ]
        },
        "SendOTPDto": {
          "type": "object",
          "properties": {
            "phoneNumber": {
              "type": "string"
            },
            "sendOTP": {
              "type": "boolean",
              "default": false
            }
          },
          "required": [
            "phoneNumber",
            "sendOTP"
          ]
        },
        "SendOtpResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            },
            "isExist": {
              "type": "boolean"
            },
            "passwordSet": {
              "type": "boolean"
            }
          },
          "required": [
            "message",
            "isExist",
            "passwordSet"
          ]
        },
        "SendDirectMessageDto": {
          "type": "object",
          "properties": {
            "phoneNumbers": {
              "description": "Array of phone numbers",
              "examples": [
                "09148528376",
                "09054523896"
              ],
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "estateCode": {
              "type": "string"
            },
            "link": {
              "type": "string"
            },
            "message": {
              "type": "string"
            },
            "role": {
              "type": "string",
              "enum": [
                "CREATE_ESTATE",
                "MANAGE_ESTATE",
                "ASSIGN_ADVISOR",
                "EDIT_ESTATE",
                "GET_ARCHIVE",
                "GET_ESTATE",
                "GET_ESTATE_ADDRESS",
                "GET_ESTATE_OWNERS",
                "EDIT_USERS",
                "GET_USER",
                "CREATE_CAT",
                "EDIT_CAT",
                "GET_CAT",
                "MANAGE_SESSION",
                "CREATE_SESSION",
                "GET_SESSION",
                "SUPER_USER",
                "USER",
                "OWNER"
              ]
            },
            "goal": {
              "type": "string",
              "enum": [
                "CREATE_ESTATE"
              ]
            }
          },
          "required": [
            "phoneNumbers",
            "estateCode",
            "link",
            "message",
            "role",
            "goal"
          ]
        },
        "SendDirectMessageResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            }
          },
          "required": [
            "message"
          ]
        },
        "CreateClientEstateRequestDto": {
          "type": "object",
          "properties": {
            "userId": {
              "type": "string"
            },
            "categoryIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "advisorId": {
              "type": "string"
            },
            "title": {
              "type": "string"
            },
            "description": {
              "type": "string"
            },
            "minMetrage": {
              "type": "number"
            },
            "maxMetrage": {
              "type": "number"
            },
            "roomCount": {
              "type": "number"
            },
            "floorCount": {
              "type": "number"
            },
            "floorUnitCount": {
              "type": "number"
            },
            "minTotalPrice": {
              "type": "object"
            },
            "maxTotalPrice": {
              "type": "object"
            },
            "maxRahnPrice": {
              "type": "object"
            },
            "minRahnPrice": {
              "type": "object"
            },
            "maxEjarePrice": {
              "type": "object"
            },
            "minEjarePrice": {
              "type": "object"
            },
            "maxMetragePrice": {
              "type": "object"
            },
            "minMetragePrice": {
              "type": "object"
            },
            "minFloor": {
              "type": "number"
            },
            "maxFloor": {
              "type": "number"
            },
            "minBuildYear": {
              "type": "number"
            },
            "maxBuildYear": {
              "type": "number"
            },
            "direction": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "budgetDetail": {
              "type": "string"
            },
            "paymentMetod": {
              "type": "string"
            },
            "paymentDetail": {
              "type": "string"
            },
            "marketEntryAt": {
              "format": "date-time",
              "type": "string"
            },
            "labelIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "sendSms": {
              "type": "boolean"
            },
            "leadId": {
              "type": "string"
            },
            "purchaseReason": {
              "type": "string",
              "enum": [
                "RESIDENCE",
                "INVESTMENT",
                "BOTH",
                "FUTURE_CONSTRUCTION",
                "BUILD_AND_SELL",
                "BUILD_AND_RESIDE",
                "CONSTRUCTION_PARTNERSHIP",
                "BUSINESS",
                "PERSONAL_USE",
                "OTHER"
              ]
            },
            "purchaseReasonOther": {
              "type": "string"
            },
            "currentResidenceProblem": {
              "type": "string",
              "description": "One or more codes joined by commas («TOO_SMALL,NO_PARKING»); \"\" clears it."
            },
            "currentResidenceProblemOther": {
              "type": "string"
            },
            "hasElevator": {
              "type": "boolean"
            },
            "hasParking": {
              "type": "boolean"
            },
            "parkingCount": {
              "type": "number"
            },
            "hasFixtures": {
              "type": "boolean"
            },
            "hasDeed": {
              "type": "boolean"
            },
            "priorities": {
              "type": "array",
              "items": {
                "type": "string",
                "enum": [
                  "PRICE",
                  "METRAGE",
                  "ELEVATOR",
                  "PARKING",
                  "NEIGHBORHOOD",
                  "LIGHT",
                  "BUILD_YEAR",
                  "AMENITIES",
                  "CONSTRUCTION_QUALITY",
                  "LAND_AREA",
                  "BUILDING_AREA",
                  "YARD",
                  "PROPERTY_WIDTH",
                  "PASSAGE_WIDTH",
                  "ROOM_COUNT",
                  "PROPERTY_CONDITION",
                  "DEED",
                  "COMMERCIAL_LOCATION",
                  "FOOT_TRAFFIC",
                  "BUSINESS_POTENTIAL",
                  "LOCATION",
                  "USAGE_TYPE",
                  "SIGNBOARD",
                  "AGE",
                  "QUALITY",
                  "DEPOSIT",
                  "RENT",
                  "PROPERTY_TYPE",
                  "ACCESS",
                  "UTILITIES",
                  "BUILDABILITY",
                  "DENSITY",
                  "FLOOR_COUNT",
                  "FRONTAGE"
                ]
              }
            },
            "filesSeenCount": {
              "type": "number"
            },
            "whyNotPurchased": {
              "type": "string"
            },
            "fundingSources": {
              "type": "array",
              "items": {
                "type": "string",
                "enum": [
                  "CASH",
                  "PROPERTY_SALE",
                  "GOLD",
                  "LOAN",
                  "RAHN_EJARE",
                  "COMBINED"
                ]
              }
            },
            "formProfile": {
              "type": "string"
            },
            "customerReadiness": {
              "type": "string"
            },
            "purchaseTimeline": {
              "type": "string"
            },
            "dealBreakers": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "canIncreaseBudget": {
              "type": "boolean",
              "nullable": true
            },
            "canExchange": {
              "type": "boolean",
              "nullable": true
            },
            "hasSellableProperty": {
              "type": "boolean",
              "nullable": true
            },
            "currentLiquidity": {
              "type": "string"
            },
            "businessType": {
              "type": "string"
            },
            "constructionQuality": {
              "type": "string"
            },
            "hasStorage": {
              "type": "boolean",
              "nullable": true
            },
            "hasBalcony": {
              "type": "boolean",
              "nullable": true
            },
            "hasYard": {
              "type": "boolean",
              "nullable": true
            },
            "frontageCount": {
              "type": "string"
            },
            "minPassageWidth": {
              "type": "number"
            },
            "minPropertyWidth": {
              "type": "number"
            },
            "maxPropertyWidth": {
              "type": "number"
            },
            "minPropertyLength": {
              "type": "number"
            },
            "maxPropertyLength": {
              "type": "number"
            },
            "propertyCondition": {
              "type": "string"
            },
            "landStatus": {
              "type": "string"
            },
            "propertyKind": {
              "type": "string"
            },
            "utilities": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "canPartnership": {
              "type": "string"
            },
            "hasSignboard": {
              "type": "boolean",
              "nullable": true
            },
            "usageType": {
              "type": "string"
            },
            "occupantCount": {
              "type": "number"
            },
            "canConvertDeposit": {
              "type": "boolean",
              "nullable": true
            },
            "minLandMetrage": {
              "type": "number"
            },
            "maxLandMetrage": {
              "type": "number"
            },
            "buildAgeRange": {
              "type": "string"
            },
            "whyNotPurchasedReasons": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "floorPreference": {
              "type": "string"
            },
            "rentPropertyType": {
              "type": "string"
            }
          },
          "required": [
            "title"
          ]
        },
        "EditClientEstateRequestDto": {
          "type": "object",
          "properties": {
            "categoryIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "advisorId": {
              "type": "string"
            },
            "title": {
              "type": "string"
            },
            "description": {
              "type": "string"
            },
            "minMetrage": {
              "type": "number"
            },
            "maxMetrage": {
              "type": "number"
            },
            "roomCount": {
              "type": "number"
            },
            "floorCount": {
              "type": "number"
            },
            "floorUnitCount": {
              "type": "number"
            },
            "minTotalPrice": {
              "type": "object"
            },
            "maxTotalPrice": {
              "type": "object"
            },
            "maxRahnPrice": {
              "type": "object"
            },
            "minRahnPrice": {
              "type": "object"
            },
            "maxEjarePrice": {
              "type": "object"
            },
            "minEjarePrice": {
              "type": "object"
            },
            "maxMetragePrice": {
              "type": "object"
            },
            "minMetragePrice": {
              "type": "object"
            },
            "minFloor": {
              "type": "number"
            },
            "maxFloor": {
              "type": "number"
            },
            "minBuildYear": {
              "type": "number"
            },
            "maxBuildYear": {
              "type": "number"
            },
            "direction": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "budgetDetail": {
              "type": "string"
            },
            "paymentMetod": {
              "type": "string"
            },
            "paymentDetail": {
              "type": "string"
            },
            "marketEntryAt": {
              "format": "date-time",
              "type": "string"
            },
            "labelIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "purchaseReason": {
              "type": "string",
              "enum": [
                "RESIDENCE",
                "INVESTMENT",
                "BOTH",
                "FUTURE_CONSTRUCTION",
                "BUILD_AND_SELL",
                "BUILD_AND_RESIDE",
                "CONSTRUCTION_PARTNERSHIP",
                "BUSINESS",
                "PERSONAL_USE",
                "OTHER"
              ]
            },
            "purchaseReasonOther": {
              "type": "string"
            },
            "currentResidenceProblem": {
              "type": "string",
              "description": "One or more codes joined by commas («TOO_SMALL,NO_PARKING»); \"\" clears it."
            },
            "currentResidenceProblemOther": {
              "type": "string"
            },
            "hasElevator": {
              "type": "boolean"
            },
            "hasParking": {
              "type": "boolean"
            },
            "parkingCount": {
              "type": "number"
            },
            "hasFixtures": {
              "type": "boolean"
            },
            "hasDeed": {
              "type": "boolean"
            },
            "priorities": {
              "type": "array",
              "items": {
                "type": "string",
                "enum": [
                  "PRICE",
                  "METRAGE",
                  "ELEVATOR",
                  "PARKING",
                  "NEIGHBORHOOD",
                  "LIGHT",
                  "BUILD_YEAR",
                  "AMENITIES",
                  "CONSTRUCTION_QUALITY",
                  "LAND_AREA",
                  "BUILDING_AREA",
                  "YARD",
                  "PROPERTY_WIDTH",
                  "PASSAGE_WIDTH",
                  "ROOM_COUNT",
                  "PROPERTY_CONDITION",
                  "DEED",
                  "COMMERCIAL_LOCATION",
                  "FOOT_TRAFFIC",
                  "BUSINESS_POTENTIAL",
                  "LOCATION",
                  "USAGE_TYPE",
                  "SIGNBOARD",
                  "AGE",
                  "QUALITY",
                  "DEPOSIT",
                  "RENT",
                  "PROPERTY_TYPE",
                  "ACCESS",
                  "UTILITIES",
                  "BUILDABILITY",
                  "DENSITY",
                  "FLOOR_COUNT",
                  "FRONTAGE"
                ]
              }
            },
            "filesSeenCount": {
              "type": "number"
            },
            "whyNotPurchased": {
              "type": "string"
            },
            "fundingSources": {
              "type": "array",
              "items": {
                "type": "string",
                "enum": [
                  "CASH",
                  "PROPERTY_SALE",
                  "GOLD",
                  "LOAN",
                  "RAHN_EJARE",
                  "COMBINED"
                ]
              }
            },
            "formProfile": {
              "type": "string"
            },
            "customerReadiness": {
              "type": "string"
            },
            "purchaseTimeline": {
              "type": "string"
            },
            "dealBreakers": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "canIncreaseBudget": {
              "type": "boolean",
              "nullable": true
            },
            "canExchange": {
              "type": "boolean",
              "nullable": true
            },
            "hasSellableProperty": {
              "type": "boolean",
              "nullable": true
            },
            "currentLiquidity": {
              "type": "string"
            },
            "businessType": {
              "type": "string"
            },
            "constructionQuality": {
              "type": "string"
            },
            "hasStorage": {
              "type": "boolean",
              "nullable": true
            },
            "hasBalcony": {
              "type": "boolean",
              "nullable": true
            },
            "hasYard": {
              "type": "boolean",
              "nullable": true
            },
            "frontageCount": {
              "type": "string"
            },
            "minPassageWidth": {
              "type": "number"
            },
            "minPropertyWidth": {
              "type": "number"
            },
            "maxPropertyWidth": {
              "type": "number"
            },
            "minPropertyLength": {
              "type": "number"
            },
            "maxPropertyLength": {
              "type": "number"
            },
            "propertyCondition": {
              "type": "string"
            },
            "landStatus": {
              "type": "string"
            },
            "propertyKind": {
              "type": "string"
            },
            "utilities": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "canPartnership": {
              "type": "string"
            },
            "hasSignboard": {
              "type": "boolean",
              "nullable": true
            },
            "usageType": {
              "type": "string"
            },
            "occupantCount": {
              "type": "number"
            },
            "canConvertDeposit": {
              "type": "boolean",
              "nullable": true
            },
            "minLandMetrage": {
              "type": "number"
            },
            "maxLandMetrage": {
              "type": "number"
            },
            "buildAgeRange": {
              "type": "string"
            },
            "whyNotPurchasedReasons": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "floorPreference": {
              "type": "string"
            },
            "rentPropertyType": {
              "type": "string"
            }
          }
        },
        "RequestCategoryDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "description": {
              "type": "string"
            },
            "dealType": {
              "type": "string"
            },
            "mainCategory": {
              "type": "string"
            },
            "isRegion": {
              "type": "string"
            }
          },
          "required": [
            "id",
            "description",
            "dealType",
            "mainCategory",
            "isRegion"
          ]
        },
        "UserInfoDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "userCode": {
              "type": "number"
            },
            "firstName": {
              "type": "string",
              "nullable": true
            },
            "lastName": {
              "type": "string",
              "nullable": true
            },
            "phoneNumber": {
              "type": "string"
            }
          },
          "required": [
            "id",
            "userCode",
            "firstName",
            "lastName",
            "phoneNumber"
          ]
        },
        "EstateRequestDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string"
            },
            "userId": {
              "type": "string"
            },
            "creatorId": {
              "type": "string"
            },
            "title": {
              "type": "string"
            },
            "categoryIds": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "advisorId": {
              "type": "string",
              "nullable": true
            },
            "description": {
              "type": "string"
            },
            "minMetrage": {
              "type": "number"
            },
            "maxMetrage": {
              "type": "number"
            },
            "roomCount": {
              "type": "number"
            },
            "floorCount": {
              "type": "number"
            },
            "floorUnitCount": {
              "type": "number"
            },
            "minTotalPrice": {
              "type": "string"
            },
            "maxTotalPrice": {
              "type": "string"
            },
            "minRahnPrice": {
              "type": "string",
              "nullable": true
            },
            "maxRahnPrice": {
              "type": "string",
              "nullable": true
            },
            "minEjarePrice": {
              "type": "string",
              "nullable": true
            },
            "maxEjarePrice": {
              "type": "string",
              "nullable": true
            },
            "minMetragePrice": {
              "type": "string"
            },
            "maxMetragePrice": {
              "type": "string"
            },
            "minFloor": {
              "type": "number"
            },
            "maxFloor": {
              "type": "number"
            },
            "minBuildYear": {
              "type": "number"
            },
            "maxBuildYear": {
              "type": "number"
            },
            "direction": {
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "budgetDetail": {
              "type": "string",
              "nullable": true
            },
            "paymentMetod": {
              "type": "string",
              "nullable": true
            },
            "paymentDetail": {
              "type": "string",
              "nullable": true
            },
            "marketEntryAt": {
              "format": "date-time",
              "type": "string",
              "nullable": true
            },
            "archiveStatus": {
              "type": "string",
              "nullable": true,
              "enum": [
                "DELETE",
                "ARCHIVE"
              ]
            },
            "archiveReason": {
              "type": "string",
              "nullable": true,
              "enum": [
                "RESERVED",
                "SOLD",
                "RENTED",
                "PURCHASED",
                "CANCELLED",
                "WAITING",
                "ELSEWHERE"
              ]
            },
            "archiveDescription": {
              "type": "string",
              "nullable": true
            },
            "createdAt": {
              "format": "date-time",
              "type": "string"
            },
            "updatedAt": {
              "format": "date-time",
              "type": "string"
            },
            "categories": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/RequestCategoryDto"
              }
            },
            "user": {
              "$ref": "#/components/schemas/UserInfoDto"
            },
            "creator": {
              "$ref": "#/components/schemas/UserInfoDto"
            },
            "advisor": {
              "nullable": true,
              "type": "object",
              "allOf": [
                {
                  "$ref": "#/components/schemas/UserInfoDto"
                }
              ]
            }
          },
          "required": [
            "id",
            "userId",
            "creatorId",
            "title",
            "categoryIds",
            "advisorId",
            "description",
            "minMetrage",
            "maxMetrage",
            "roomCount",
            "floorCount",
            "floorUnitCount",
            "minTotalPrice",
            "maxTotalPrice",
            "minRahnPrice",
            "maxRahnPrice",
            "minEjarePrice",
            "maxEjarePrice",
            "minMetragePrice",
            "maxMetragePrice",
            "minFloor",
            "maxFloor",
            "minBuildYear",
            "maxBuildYear",
            "direction",
            "budgetDetail",
            "paymentMetod",
            "paymentDetail",
            "marketEntryAt",
            "archiveStatus",
            "archiveReason",
            "archiveDescription",
            "createdAt",
            "updatedAt",
            "categories",
            "user",
            "creator",
            "advisor"
          ]
        },
        "RequestResultDto": {
          "type": "object",
          "properties": {
            "estateRequest": {
              "$ref": "#/components/schemas/EstateRequestDto"
            }
          },
          "required": [
            "estateRequest"
          ]
        },
        "ClientEstateRequestDetailDataDto": {
          "type": "object",
          "properties": {
            "requestResult": {
              "$ref": "#/components/schemas/RequestResultDto"
            },
            "allParents": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/ParentCategoryDto"
              }
            }
          },
          "required": [
            "requestResult",
            "allParents"
          ]
        },
        "GetClientEstateRequestResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            },
            "data": {
              "$ref": "#/components/schemas/ClientEstateRequestDetailDataDto"
            }
          },
          "required": [
            "message",
            "data"
          ]
        },
        "GetClientEstateRequestListResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            },
            "data": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/RequestResultDto"
              }
            },
            "meta": {
              "$ref": "#/components/schemas/Pagination"
            }
          },
          "required": [
            "message",
            "data",
            "meta"
          ]
        },
        "GetAdminClientEstateRequestListResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            },
            "data": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/RequestResultDto"
              }
            },
            "meta": {
              "$ref": "#/components/schemas/Pagination"
            }
          },
          "required": [
            "message",
            "data",
            "meta"
          ]
        },
        "DealShareDto": {
          "type": "object",
          "properties": {
            "advisorId": {
              "type": "string",
              "format": "uuid"
            },
            "percent": {
              "type": "number",
              "minimum": 0,
              "maximum": 100
            }
          },
          "required": [
            "advisorId",
            "percent"
          ]
        },
        "ChangeClientEstateRequestArchiveStatusDto": {
          "type": "object",
          "properties": {
            "status": {
              "type": "string",
              "enum": [
                "ACTIVE",
                "ARCHIVE",
                "DELETE"
              ]
            },
            "archiveReason": {
              "type": "string",
              "enum": [
                "RESERVED",
                "SOLD",
                "RENTED",
                "PURCHASED",
                "CANCELLED",
                "WAITING",
                "ELSEWHERE"
              ]
            },
            "archiveDescription": {
              "type": "string"
            },
            "closedEstateId": {
              "type": "string",
              "description": "Won closes only: the file they bought / reserved / rented.",
              "format": "uuid"
            },
            "closedPrice": {
              "type": "string",
              "description": "Won closes only: the deal price in toman, digits only.",
              "pattern": "^\\d{1,15}$"
            },
            "closedRentPrice": {
              "type": "string",
              "description": "Won rent closes only: the monthly rent in toman (closedPrice = the رهن).",
              "pattern": "^\\d{1,15}$"
            },
            "closedBuyerCommission": {
              "type": "string",
              "description": "Won closes only: what the buyer paid as commission, in toman.",
              "pattern": "^\\d{1,15}$"
            },
            "closedSellerCommission": {
              "type": "string",
              "description": "Won closes only: what the seller paid as commission, in toman.",
              "pattern": "^\\d{1,15}$"
            },
            "shares": {
              "description": "Won closes only, with two or more advisors on the deal: each one's percent, 100 in all.",
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/DealShareDto"
              }
            }
          },
          "required": [
            "status"
          ]
        },
        "GetPendingClientEstateRequestListResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string"
            },
            "data": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/RequestResultDto"
              }
            },
            "meta": {
              "$ref": "#/components/schemas/Pagination"
            }
          },
          "required": [
            "message",
            "data",
            "meta"
          ]
        },
        "CreateTaskDto": {
          "type": "object",
          "properties": {
            "title": {
              "type": "string"
            },
            "description": {
              "type": "string"
            },
            "deadline": {
              "format": "date-time",
              "type": "string"
            },
            "status": {
              "type": "string",
              "enum": [
                "PENDING",
                "IN_PROGRESS",
                "DONE",
                "CANCELED"
              ]
            },
            "isAllDay": {
              "type": "boolean",
              "description": "فقط روز مهم است (بدون ساعت). بدون deadline معنا ندارد."
            },
            "goalId": {
              "type": "string",
              "description": "هدف فعالیت (جدول ActivityGoal)، مثلاً «هماهنگی بازدید» برای تماس.",
              "format": "uuid"
            },
            "adChannelId": {
              "type": "string",
              "description": "فقط برای تبلیغ (جدول AdChannel).",
              "format": "uuid"
            },
            "userId": {
              "type": "string",
              "format": "uuid"
            },
            "estateId": {
              "type": "string",
              "format": "uuid"
            },
            "clientEstateRequestId": {
              "type": "string",
              "format": "uuid"
            },
            "visitId": {
              "type": "string",
              "format": "uuid"
            },
            "meetingId": {
              "type": "string",
              "format": "uuid"
            },
            "activityType": {
              "type": "string",
              "enum": [
                "CALL",
                "VISIT",
                "MEETING",
                "AD",
                "INSPECTION",
                "TASK"
              ]
            },
            "outcome": {
              "type": "object"
            },
            "outcomeNote": {
              "type": "string"
            }
          },
          "required": [
            "title"
          ]
        },
        "EditTaskDto": {
          "type": "object",
          "properties": {
            "title": {
              "type": "string"
            },
            "description": {
              "type": "string"
            },
            "deadline": {
              "format": "date-time",
              "type": "string",
              "nullable": true
            },
            "status": {
              "type": "string",
              "enum": [
                "PENDING",
                "IN_PROGRESS",
                "DONE",
                "CANCELED"
              ]
            },
            "isAllDay": {
              "type": "boolean",
              "description": "فقط روز مهم است (بدون ساعت). بدون deadline معنا ندارد."
            },
            "goalId": {
              "type": "string",
              "description": "هدف فعالیت (جدول ActivityGoal)، مثلاً «هماهنگی بازدید» برای تماس.",
              "format": "uuid"
            },
            "adChannelId": {
              "type": "string",
              "description": "فقط برای تبلیغ (جدول AdChannel).",
              "format": "uuid"
            },
            "goalOutcomeId": {
              "type": "string",
              "description": "ثبت نتیجه‌ی هدف؛ فعالیت را انجام‌شده می‌کند.",
              "format": "uuid"
            },
            "userId": {
              "type": "string",
              "format": "uuid"
            },
            "estateId": {
              "type": "string",
              "format": "uuid"
            },
            "clientEstateRequestId": {
              "type": "string",
              "format": "uuid"
            },
            "visitId": {
              "type": "string",
              "format": "uuid"
            },
            "meetingId": {
              "type": "string",
              "format": "uuid"
            },
            "activityType": {
              "type": "string",
              "enum": [
                "CALL",
                "VISIT",
                "MEETING",
                "AD",
                "INSPECTION",
                "TASK"
              ]
            },
            "outcome": {
              "type": "object"
            },
            "callOutcome": {
              "type": "object"
            },
            "outcomeNote": {
              "type": "string"
            }
          }
        },
        "CreateVisitDto": {
          "type": "object",
          "properties": {
            "title": {
              "type": "string"
            },
            "description": {
              "type": "string"
            },
            "result": {
              "type": "object"
            },
            "visitTime": {
              "format": "date-time",
              "type": "string"
            },
            "isActive": {
              "type": "boolean"
            },
            "estateId": {
              "type": "string"
            },
            "advisorId": {
              "type": "string"
            },
            "customerId": {
              "type": "string"
            },
            "leadId": {
              "type": "string"
            },
            "clientEstateRequestId": {
              "type": "string"
            }
          },
          "required": [
            "title",
            "visitTime",
            "isActive",
            "estateId",
            "advisorId",
            "customerId"
          ]
        },
        "EditVisitDto": {
          "type": "object",
          "properties": {
            "title": {
              "type": "string"
            },
            "description": {
              "type": "string"
            },
            "result": {
              "type": "object"
            },
            "visitTime": {
              "format": "date-time",
              "type": "string"
            },
            "isActive": {
              "type": "boolean"
            },
            "estateId": {
              "type": "string"
            },
            "advisorId": {
              "type": "string"
            },
            "customerId": {
              "type": "string"
            },
            "leadId": {
              "type": "string"
            },
            "visitResult": {
              "type": "string",
              "enum": [
                "PENDING",
                "LIKE",
                "DISLIKE",
                "CANCELED",
                "CONSIDERING",
                "NOT_CHOSEN"
              ]
            },
            "outcomeNote": {
              "type": "string"
            }
          }
        },
        "GetVisitResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string",
              "example": "اطلاعات بازدید با موفقیت دریافت شد"
            },
            "data": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string"
                },
                "title": {
                  "type": "string"
                },
                "description": {
                  "type": "string",
                  "nullable": true
                },
                "result": {
                  "type": "object",
                  "nullable": true,
                  "additionalProperties": true
                },
                "visitTime": {
                  "type": "string",
                  "format": "date-time"
                },
                "isActive": {
                  "type": "boolean"
                },
                "estateId": {
                  "type": "string"
                },
                "advisorId": {
                  "type": "string"
                },
                "customerId": {
                  "type": "string"
                },
                "visitResult": {
                  "type": "string",
                  "enum": [
                    "PENDING",
                    "LIKE",
                    "DISLIKE",
                    "CANCELED",
                    "CONSIDERING",
                    "NOT_CHOSEN"
                  ],
                  "nullable": true
                },
                "outcomeNote": {
                  "type": "string",
                  "nullable": true
                },
                "advisor": {
                  "type": "object",
                  "properties": {
                    "id": {
                      "type": "string"
                    },
                    "firstName": {
                      "type": "string",
                      "nullable": true
                    },
                    "lastName": {
                      "type": "string",
                      "nullable": true
                    }
                  }
                },
                "customer": {
                  "type": "object",
                  "properties": {
                    "id": {
                      "type": "string"
                    },
                    "firstName": {
                      "type": "string",
                      "nullable": true
                    },
                    "lastName": {
                      "type": "string",
                      "nullable": true
                    }
                  }
                },
                "estate": {
                  "type": "object",
                  "properties": {
                    "id": {
                      "type": "string"
                    },
                    "title": {
                      "type": "string"
                    },
                    "owners": {
                      "type": "array",
                      "items": {
                        "type": "object",
                        "properties": {
                          "id": {
                            "type": "string"
                          },
                          "firstName": {
                            "type": "string",
                            "nullable": true
                          },
                          "lastName": {
                            "type": "string",
                            "nullable": true
                          }
                        }
                      }
                    },
                    "ownerships": {
                      "type": "array",
                      "items": {
                        "type": "object",
                        "properties": {
                          "userId": {
                            "type": "string"
                          },
                          "percentage": {
                            "type": "number"
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          },
          "required": [
            "message",
            "data"
          ]
        },
        "GetVisitListResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string",
              "example": "لیست بازدیدها با موفقیت دریافت شد"
            },
            "data": {
              "type": "array",
              "items": {
                "type": "object",
                "properties": {
                  "id": {
                    "type": "string"
                  },
                  "title": {
                    "type": "string"
                  },
                  "description": {
                    "type": "string",
                    "nullable": true
                  },
                  "result": {
                    "type": "object",
                    "nullable": true,
                    "additionalProperties": true
                  },
                  "visitTime": {
                    "type": "string",
                    "format": "date-time"
                  },
                  "isActive": {
                    "type": "boolean"
                  },
                  "estateId": {
                    "type": "string"
                  },
                  "advisorId": {
                    "type": "string"
                  },
                  "customerId": {
                    "type": "string"
                  },
                  "visitResult": {
                    "type": "string",
                    "nullable": true,
                    "enum": [
                      "PENDING",
                      "SUCCESS",
                      "FAILED",
                      "CANCEL"
                    ]
                  },
                  "outcomeNote": {
                    "type": "string",
                    "nullable": true
                  },
                  "advisor": {
                    "type": "object",
                    "properties": {
                      "id": {
                        "type": "string"
                      },
                      "firstName": {
                        "type": "string",
                        "nullable": true
                      },
                      "lastName": {
                        "type": "string",
                        "nullable": true
                      }
                    }
                  },
                  "customer": {
                    "type": "object",
                    "properties": {
                      "id": {
                        "type": "string"
                      },
                      "firstName": {
                        "type": "string",
                        "nullable": true
                      },
                      "lastName": {
                        "type": "string",
                        "nullable": true
                      }
                    }
                  },
                  "estate": {
                    "type": "object",
                    "properties": {
                      "id": {
                        "type": "string"
                      },
                      "title": {
                        "type": "string"
                      },
                      "owners": {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "id": {
                              "type": "string"
                            },
                            "firstName": {
                              "type": "string",
                              "nullable": true
                            },
                            "lastName": {
                              "type": "string",
                              "nullable": true
                            }
                          }
                        }
                      },
                      "ownerships": {
                        "type": "array",
                        "items": {
                          "type": "object",
                          "properties": {
                            "userId": {
                              "type": "string"
                            },
                            "percentage": {
                              "type": "number"
                            }
                          }
                        }
                      }
                    }
                  }
                }
              }
            },
            "meta": {
              "type": "object",
              "properties": {
                "total": {
                  "type": "number"
                },
                "page": {
                  "type": "number"
                },
                "limit": {
                  "type": "number"
                },
                "pageCount": {
                  "type": "number"
                }
              }
            }
          },
          "required": [
            "message",
            "data",
            "meta"
          ]
        },
        "OpenLeadDto": {
          "type": "object",
          "properties": {
            "customerId": {
              "type": "string",
              "format": "uuid"
            },
            "advisorId": {
              "type": "string",
              "description": "Managers only: who takes it. None = the viewer.",
              "format": "uuid"
            },
            "note": {
              "type": "string",
              "maxLength": 1000
            }
          },
          "required": [
            "customerId"
          ]
        },
        "AssignLeadDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "format": "uuid"
            },
            "advisorId": {
              "type": "string",
              "format": "uuid"
            },
            "note": {
              "type": "string",
              "maxLength": 1000
            }
          },
          "required": [
            "id",
            "advisorId"
          ]
        },
        "EditLeadNoteDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "format": "uuid"
            },
            "note": {
              "type": "string",
              "description": "Empty = no note.",
              "maxLength": 1000
            }
          },
          "required": [
            "id"
          ]
        },
        "RejectLeadDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "format": "uuid"
            },
            "reason": {
              "type": "string",
              "enum": [
                "NO_ANSWER",
                "WRONG_NUMBER",
                "NOT_NOW",
                "ELSEWHERE",
                "DUPLICATE",
                "OTHER"
              ]
            },
            "note": {
              "type": "string",
              "maxLength": 500
            }
          },
          "required": [
            "id",
            "reason"
          ]
        },
        "CreateLeadDto": {
          "type": "object",
          "properties": {
            "customerId": {
              "type": "string",
              "format": "uuid"
            },
            "firstName": {
              "type": "string"
            },
            "lastName": {
              "type": "string"
            },
            "phoneNumber": {
              "type": "string"
            },
            "estateId": {
              "type": "string",
              "format": "uuid"
            },
            "clientEstateRequestId": {
              "type": "string",
              "format": "uuid"
            },
            "intent": {
              "type": "string",
              "enum": [
                "BUYER",
                "SELLER"
              ]
            }
          }
        },
        "EditLeadDto": {
          "type": "object",
          "properties": {
            "estateId": {
              "type": "string",
              "nullable": true,
              "format": "uuid"
            },
            "clientEstateRequestId": {
              "type": "string",
              "nullable": true,
              "format": "uuid"
            },
            "stage": {
              "type": "string",
              "enum": [
                "LEAD",
                "NEEDS_ASSESSMENT",
                "VISIT",
                "MEETING",
                "DECISION"
              ]
            }
          }
        },
        "ChangeLeadArchiveStatusDto": {
          "type": "object",
          "properties": {
            "status": {
              "type": "string",
              "enum": [
                "ACTIVE",
                "ARCHIVE"
              ]
            }
          },
          "required": [
            "status"
          ]
        },
        "ResolveLeadMeetingDto": {
          "type": "object",
          "properties": {
            "meetingId": {
              "type": "string",
              "format": "uuid"
            },
            "outcome": {
              "type": "string",
              "enum": [
                "WON",
                "LOST"
              ]
            },
            "lostPath": {
              "type": "string",
              "enum": [
                "NEEDS_ASSESSMENT",
                "NEW_VISIT",
                "ARCHIVE_LOST"
              ]
            },
            "reason": {
              "type": "string"
            }
          },
          "required": [
            "meetingId",
            "outcome"
          ]
        },
        "GetLeadListResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string",
              "example": "لیست سرنخ‌ها با موفقیت دریافت شد"
            },
            "data": {
              "type": "array",
              "items": {
                "type": "object"
              }
            },
            "meta": {
              "type": "object",
              "properties": {
                "total": {
                  "type": "number"
                },
                "page": {
                  "type": "number"
                },
                "limit": {
                  "type": "number"
                },
                "pageCount": {
                  "type": "number"
                }
              }
            }
          },
          "required": [
            "message",
            "data"
          ]
        },
        "CreateRoomDto": {
          "type": "object",
          "properties": {
            "name": {
              "type": "string"
            },
            "description": {
              "type": "string"
            },
            "isActive": {
              "type": "boolean"
            },
            "sortOrder": {
              "type": "number",
              "minimum": 0
            },
            "ignoreConflicts": {
              "type": "boolean"
            },
            "requiresApproval": {
              "type": "boolean"
            }
          },
          "required": [
            "name"
          ]
        },
        "EditRoomDto": {
          "type": "object",
          "properties": {
            "name": {
              "type": "string"
            },
            "description": {
              "type": "string",
              "nullable": true
            },
            "isActive": {
              "type": "boolean"
            },
            "sortOrder": {
              "type": "number",
              "minimum": 0
            },
            "ignoreConflicts": {
              "type": "boolean"
            },
            "requiresApproval": {
              "type": "boolean"
            }
          }
        },
        "CreateMeetingUserDto": {
          "type": "object",
          "properties": {
            "userId": {
              "type": "string",
              "format": "uuid"
            },
            "percent": {
              "type": "number",
              "minimum": 0,
              "maximum": 100
            }
          },
          "required": [
            "userId"
          ]
        },
        "CreateMeetingDto": {
          "type": "object",
          "properties": {
            "sendReminderSms": {
              "type": "boolean"
            },
            "title": {
              "type": "string"
            },
            "description": {
              "type": "string"
            },
            "startSession": {
              "type": "string",
              "description": "لحظه‌ی شروع (ISO با منطقه‌ی زمانی)؛ ساعت آزاد است، نه از فهرست ساعت‌های ثابت."
            },
            "durationMinutes": {
              "type": "number",
              "minimum": 15,
              "maximum": 480
            },
            "roomId": {
              "type": "string",
              "format": "uuid"
            },
            "customerId": {
              "type": "string",
              "format": "uuid"
            },
            "estateId": {
              "type": "string",
              "format": "uuid"
            },
            "leadId": {
              "type": "string",
              "format": "uuid"
            },
            "clientEstateRequestId": {
              "type": "string",
              "format": "uuid"
            },
            "meetingType": {
              "type": "string"
            },
            "sellerName": {
              "type": "string"
            },
            "users": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/CreateMeetingUserDto"
              }
            }
          },
          "required": [
            "startSession",
            "roomId"
          ]
        },
        "ReviewMeetingDto": {
          "type": "object",
          "properties": {
            "status": {
              "type": "string",
              "enum": [
                "PENDING",
                "APPROVED",
                "REJECTED",
                "CANCELED",
                "DONE"
              ]
            },
            "rejectReason": {
              "type": "string"
            }
          },
          "required": [
            "status"
          ]
        },
        "RecordMeetingOutcomeDto": {
          "type": "object",
          "properties": {
            "outcome": {
              "type": "string",
              "enum": [
                "LIKE",
                "DISLIKE",
                "CONSIDERING"
              ]
            },
            "outcomeNote": {
              "type": "string"
            },
            "finalPrice": {
              "type": "string",
              "description": "«به توافق رسیدند»: the agreed price in toman (kept on `ownerFinalPrice`).",
              "pattern": "^\\d{1,15}$"
            }
          },
          "required": [
            "outcome"
          ]
        },
        "RescheduleMeetingDto": {
          "type": "object",
          "properties": {
            "startSession": {
              "type": "string"
            },
            "durationMinutes": {
              "type": "number",
              "minimum": 15,
              "maximum": 480
            },
            "roomId": {
              "type": "string",
              "format": "uuid"
            }
          },
          "required": [
            "startSession"
          ]
        },
        "CollabInviteDto": {
          "type": "object",
          "properties": {
            "requestId": {
              "type": "string",
              "format": "uuid"
            },
            "estateId": {
              "type": "string",
              "description": "MATCH: the file of mine that fits their customer.",
              "format": "uuid"
            },
            "percent": {
              "type": "number",
              "description": "My share of the commission; the other gets the rest.",
              "minimum": 10,
              "maximum": 90
            },
            "note": {
              "type": "string",
              "maxLength": 400
            }
          },
          "required": [
            "requestId"
          ]
        },
        "CollabAnswerDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "format": "uuid"
            },
            "accept": {
              "type": "boolean"
            }
          },
          "required": [
            "id",
            "accept"
          ]
        },
        "CollabIdDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "format": "uuid"
            }
          },
          "required": [
            "id"
          ]
        },
        "VisitCoordinationAnswerDto": {
          "type": "object",
          "properties": {
            "visitId": {
              "type": "string",
              "format": "uuid"
            },
            "answer": {
              "type": "string",
              "enum": [
                "CONFIRM",
                "OTHER_TIME",
                "DECLINE"
              ]
            },
            "time": {
              "type": "string",
              "description": "OTHER_TIME: the time offered instead."
            },
            "reason": {
              "type": "string",
              "description": "DECLINE",
              "enum": [
                "OWNER_AWAY",
                "SOLD",
                "NO_KEY",
                "OTHER"
              ]
            }
          },
          "required": [
            "visitId",
            "answer"
          ]
        },
        "VisitIdDto": {
          "type": "object",
          "properties": {
            "visitId": {
              "type": "string",
              "format": "uuid"
            }
          },
          "required": [
            "visitId"
          ]
        },
        "SaveAgendaOrderDto": {
          "type": "object",
          "properties": {
            "day": {
              "type": "string"
            },
            "keys": {
              "maxItems": 1000,
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "day",
            "keys"
          ]
        },
        "DismissNextWorkDto": {
          "type": "object",
          "properties": {
            "key": {
              "type": "string"
            },
            "days": {
              "type": "number",
              "minimum": 1,
              "maximum": 30
            }
          },
          "required": [
            "key"
          ]
        },
        "MarkEstateOfferDto": {
          "type": "object",
          "properties": {
            "estateId": {
              "type": "string",
              "format": "uuid"
            },
            "customerId": {
              "type": "string",
              "format": "uuid"
            },
            "requestId": {
              "type": "string",
              "description": "The purchase request it was offered for, when known.",
              "format": "uuid"
            }
          },
          "required": [
            "estateId",
            "customerId"
          ]
        },
        "ReactEstateOfferDto": {
          "type": "object",
          "properties": {
            "estateId": {
              "type": "string",
              "format": "uuid"
            },
            "customerId": {
              "type": "string",
              "format": "uuid"
            },
            "reaction": {
              "type": "string",
              "nullable": true,
              "enum": [
                "LIKE",
                "DISLIKE",
                null
              ]
            },
            "requestId": {
              "type": "string",
              "description": "The request it was offered under; without it, the latest offer.",
              "format": "uuid"
            }
          },
          "required": [
            "estateId",
            "customerId",
            "reaction"
          ]
        },
        "RecordDealDto": {
          "type": "object",
          "properties": {
            "requestId": {
              "type": "string",
              "format": "uuid"
            },
            "estateId": {
              "type": "string",
              "format": "uuid"
            },
            "price": {
              "type": "string",
              "description": "The deal price in toman, digits only (a rent: the رهن).",
              "pattern": "^\\d{1,15}$"
            },
            "rentPrice": {
              "type": "string",
              "description": "A rent: the monthly rent in toman, digits only.",
              "pattern": "^\\d{1,15}$"
            },
            "buyerCommission": {
              "type": "string",
              "description": "What the buyer paid as commission, in toman, digits only.",
              "pattern": "^\\d{1,15}$"
            },
            "sellerCommission": {
              "type": "string",
              "description": "What the seller paid as commission, in toman, digits only.",
              "pattern": "^\\d{1,15}$"
            },
            "shares": {
              "description": "With two or more advisors on the deal: each one's percent, 100 in all.",
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/DealShareDto"
              }
            },
            "description": {
              "type": "string",
              "maxLength": 1000
            }
          },
          "required": [
            "requestId",
            "estateId"
          ]
        },
        "EditDealDto": {
          "type": "object",
          "properties": {
            "requestId": {
              "type": "string",
              "format": "uuid"
            },
            "price": {
              "type": "string",
              "description": "The deal price in toman, digits only (a rent: the رهن).",
              "pattern": "^\\d{1,15}$"
            },
            "rentPrice": {
              "type": "string",
              "description": "A rent: the monthly rent in toman, digits only.",
              "pattern": "^\\d{1,15}$"
            },
            "buyerCommission": {
              "type": "string",
              "pattern": "^\\d{1,15}$"
            },
            "sellerCommission": {
              "type": "string",
              "pattern": "^\\d{1,15}$"
            },
            "shares": {
              "description": "With two or more advisors on the deal: each one's percent, 100 in all.",
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/DealShareDto"
              }
            }
          },
          "required": [
            "requestId"
          ]
        },
        "UndoDealDto": {
          "type": "object",
          "properties": {
            "requestId": {
              "type": "string",
              "format": "uuid"
            },
            "estateId": {
              "type": "string",
              "format": "uuid"
            }
          }
        },
        "ArchiveStaleRequestsDto": {
          "type": "object",
          "properties": {
            "quietDays": {
              "type": "number",
              "minimum": 7
            },
            "advisorId": {
              "type": "string",
              "description": "An advisor id, or \"all\" (default)."
            },
            "reason": {
              "type": "string",
              "enum": [
                "WAITING",
                "CANCELLED"
              ]
            }
          },
          "required": [
            "quietDays",
            "reason"
          ]
        },
        "ArchiveStaleFilesDto": {
          "type": "object",
          "properties": {
            "quietDays": {
              "type": "number",
              "minimum": 7
            },
            "advisorId": {
              "type": "string",
              "description": "An advisor id, or \"all\" (default)."
            },
            "reason": {
              "type": "string",
              "enum": [
                "WAITING",
                "CANCELLED"
              ]
            }
          },
          "required": [
            "quietDays",
            "reason"
          ]
        },
        "CreateFileFolderDto": {
          "type": "object",
          "properties": {
            "name": {
              "type": "string",
              "maxLength": 40
            },
            "color": {
              "type": "string",
              "enum": [
                "destructive",
                "warning",
                "brand",
                "highlight",
                "filter",
                "success",
                "neutral"
              ]
            },
            "fileLimit": {
              "type": "number",
              "nullable": true,
              "description": "Files per advisor; null clears it.",
              "minimum": 1
            },
            "isHardLimit": {
              "type": "boolean"
            },
            "rhythmDays": {
              "type": "number",
              "nullable": true,
              "description": "Null clears it.",
              "minimum": 1
            }
          },
          "required": [
            "name"
          ]
        },
        "OrderFileFoldersDto": {
          "type": "object",
          "properties": {
            "ids": {
              "description": "Every folder's id, in the new order.",
              "minItems": 1,
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "ids"
          ]
        },
        "PlaceFileDto": {
          "type": "object",
          "properties": {
            "estateId": {
              "type": "string"
            },
            "folderId": {
              "type": "string"
            },
            "advisorId": {
              "type": "string",
              "description": "Managers only: whose placement; none = all of the file's advisors («همه»)."
            },
            "swapEstateId": {
              "type": "string",
              "description": "A full hard folder: this file leaves it, for the folder `estateId` came from."
            }
          },
          "required": [
            "estateId",
            "folderId"
          ]
        },
        "UpdateFileFolderDto": {
          "type": "object",
          "properties": {
            "name": {
              "type": "string",
              "maxLength": 40
            },
            "color": {
              "type": "string",
              "enum": [
                "destructive",
                "warning",
                "brand",
                "highlight",
                "filter",
                "success",
                "neutral"
              ]
            },
            "fileLimit": {
              "type": "number",
              "nullable": true,
              "description": "Files per advisor; null clears it.",
              "minimum": 1
            },
            "isHardLimit": {
              "type": "boolean"
            },
            "rhythmDays": {
              "type": "number",
              "nullable": true,
              "description": "Null clears it.",
              "minimum": 1
            }
          }
        },
        "SaveActivityGoalDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "format": "uuid"
            },
            "label": {
              "type": "string",
              "maxLength": 60
            },
            "requiresCustomer": {
              "type": "boolean"
            },
            "requiresEstate": {
              "type": "boolean"
            },
            "isActive": {
              "type": "boolean"
            }
          },
          "required": [
            "label"
          ]
        },
        "SaveActivityGoalOutcomeDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "format": "uuid"
            },
            "goalId": {
              "type": "string",
              "description": "Required on create.",
              "format": "uuid"
            },
            "label": {
              "type": "string",
              "maxLength": 60
            },
            "tone": {
              "type": "string",
              "enum": [
                "GOOD",
                "FOLLOW_UP",
                "CLOSED"
              ]
            },
            "isActive": {
              "type": "boolean"
            }
          },
          "required": [
            "label",
            "tone"
          ]
        },
        "SaveAdChannelDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "format": "uuid"
            },
            "label": {
              "type": "string",
              "maxLength": 40
            },
            "isActive": {
              "type": "boolean"
            }
          },
          "required": [
            "label"
          ]
        },
        "SaveNextActionRuleDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "format": "uuid"
            },
            "goalOutcomeId": {
              "type": "string",
              "format": "uuid"
            },
            "sourceType": {
              "type": "string",
              "enum": [
                "VISIT",
                "MEETING"
              ]
            },
            "outcome": {
              "type": "string",
              "enum": [
                "LIKE",
                "DISLIKE",
                "CONSIDERING"
              ]
            },
            "suggestedType": {
              "type": "string",
              "enum": [
                "CALL",
                "VISIT",
                "MEETING",
                "AD",
                "INSPECTION",
                "TASK"
              ]
            },
            "suggestedGoalId": {
              "type": "string",
              "format": "uuid"
            },
            "action": {
              "type": "string",
              "enum": [
                "CREATE_REQUEST",
                "CREATE_ESTATE",
                "EDIT_ESTATE",
                "ARCHIVE_ESTATE",
                "CLOSE_LEAD",
                "RECORD_DEAL"
              ]
            },
            "defaultDue": {
              "type": "string",
              "enum": [
                "TODAY",
                "TOMORROW",
                "IN_3_DAYS",
                "NEXT_WEEK",
                "NONE"
              ]
            },
            "descriptionTemplate": {
              "type": "string",
              "maxLength": 300
            },
            "isActive": {
              "type": "boolean"
            }
          }
        },
        "ReorderActivitySettingsDto": {
          "type": "object",
          "properties": {
            "kind": {
              "type": "string",
              "enum": [
                "goal",
                "outcome",
                "channel",
                "rule"
              ]
            },
            "ids": {
              "maxItems": 200,
              "type": "array",
              "items": {
                "type": "string",
                "format": "uuid"
              }
            }
          },
          "required": [
            "kind",
            "ids"
          ]
        },
        "NextActionDto": {
          "type": "object",
          "properties": {
            "activityType": {
              "type": "string",
              "enum": [
                "CALL",
                "AD",
                "INSPECTION",
                "TASK"
              ]
            },
            "deadline": {
              "format": "date-time",
              "type": "string",
              "description": "نبودنش یعنی «بدون تاریخ»."
            },
            "isAllDay": {
              "type": "boolean"
            },
            "goalId": {
              "type": "string",
              "format": "uuid"
            },
            "adChannelId": {
              "type": "string",
              "format": "uuid"
            },
            "title": {
              "type": "string",
              "description": "فقط برای «کار دیگر» (TASK) که عنوانش را خود مشاور می‌نویسد."
            },
            "description": {
              "type": "string"
            }
          },
          "required": [
            "activityType"
          ]
        },
        "RecordActivityOutcomeDto": {
          "type": "object",
          "properties": {
            "itemType": {
              "type": "string",
              "enum": [
                "TASK",
                "MEETING",
                "VISIT"
              ]
            },
            "itemId": {
              "type": "string",
              "format": "uuid"
            },
            "outcome": {
              "type": "string",
              "description": "برای فعالیت هدف‌دار به‌جای آن goalOutcomeId فرستاده می‌شود؛ «کارشناسی» هیچ‌کدام را\nنمی‌فرستد (فقط outcomeNote). نبودنش برای بقیه در usecase رد می‌شود.",
              "enum": [
                "LIKE",
                "DISLIKE",
                "CONSIDERING",
                "ARRANGED",
                "FOLLOW_UP",
                "NO_ANSWER",
                "LOST"
              ]
            },
            "goalOutcomeId": {
              "type": "string",
              "format": "uuid"
            },
            "outcomeNote": {
              "type": "string"
            },
            "finalPrice": {
              "type": "string",
              "description": "A meeting's «به توافق رسیدند»: the agreed price in toman.",
              "pattern": "^\\d{1,15}$"
            },
            "dislikeReason": {
              "type": "string",
              "description": "A visit's «نپسندید» only: why (the market feedback on «فروشنده‌ها»).",
              "enum": [
                "PRICE",
                "METRAGE",
                "LOCATION",
                "BUILDING",
                "OTHER"
              ]
            },
            "nextAction": {
              "$ref": "#/components/schemas/NextActionDto"
            }
          },
          "required": [
            "itemType",
            "itemId"
          ]
        },
        "GetRelatedCustomersResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string",
              "example": "لیست درخواست‌های مرتبط با موفقیت دریافت شد"
            },
            "data": {
              "example": [
                {
                  "estateRequest": {
                    "id": "8fab8646-5b70-48ad-875e-1d5f625b4f8c",
                    "title": "خرید ویلا مسکونی در آبرسان",
                    "userId": "80e60286-9315-44c3-bdad-c15b11e5a5d8",
                    "creatorId": "7dd05509-15a3-45ce-8344-f38931b2ee1f",
                    "advisorId": "7dd05509-15a3-45ce-8344-f38931b2ee1f",
                    "minMetrage": 5000,
                    "maxMetrage": 100000,
                    "categories": [
                      {
                        "id": "fbadfd7e-e98a-4eab-8a27-e3e68f6e4384",
                        "level": 3,
                        "name": "آبرسان",
                        "isRegion": true
                      }
                    ],
                    "user": {
                      "id": "80e60286-9315-44c3-bdad-c15b11b2ee5d8",
                      "firstName": "علی",
                      "lastName": "محمدی",
                      "phoneNumber": "0912xxxxxxx"
                    },
                    "creator": {
                      "id": "7dd05509-15a3-45ce-8344-f38931b2ee1f",
                      "firstName": "مریم",
                      "lastName": "احمدی"
                    },
                    "advisor": {
                      "id": "7dd05509-15a3-45ce-8344-f38931b2ee1f",
                      "firstName": "مریم",
                      "lastName": "احمدی"
                    }
                  }
                }
              ],
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "message",
            "data"
          ]
        },
        "GetRelatedEstateResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string",
              "example": "لیست ملک‌های مرتبط با موفقیت دریافت شد"
            },
            "data": {
              "example": [
                {
                  "estate": {
                    "id": "60feb029-e41a-4634-a92a-d4787a83c947",
                    "title": "فروش ویلا مسکونی 5000 متر در آبرسان",
                    "address": "چهارراه خطیب کوچه امیررفیعی پلاک 44",
                    "metrage": 5000,
                    "status": "PENDING",
                    "totalPrice": "5000000000",
                    "estateCode": 1,
                    "createdAt": "2026-08-04T09:12:54.694Z",
                    "updatedAt": "2026-08-04T09:31:21.987Z"
                  },
                  "relations": {
                    "category": {
                      "id": "fbadfd7e-e98a-4eab-8a27-e3e68f6e4384",
                      "level": 3,
                      "name": "آبرسان",
                      "isRegion": true
                    },
                    "advisers": [
                      {
                        "id": "7dd05509-15a3-45ce-8344-f38931b2ee1f",
                        "firstName": "مریم",
                        "lastName": "احمدی"
                      }
                    ],
                    "owners": [
                      {
                        "id": "7dd05509-15a3-45ce-8344-f38931b2ee1f",
                        "firstName": "علی",
                        "lastName": "محمدی",
                        "phoneNumber": "0912xxxxxxx",
                        "ownershipPercentage": 100
                      }
                    ]
                  }
                }
              ],
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          },
          "required": [
            "message",
            "data"
          ]
        },
        "AgendaItemDto": {
          "type": "object",
          "properties": {
            "type": {
              "enum": [
                "TASK",
                "MEETING",
                "VISIT"
              ],
              "type": "string"
            },
            "id": {
              "type": "string"
            },
            "title": {
              "type": "string"
            },
            "displayTime": {
              "type": "string",
              "format": "date-time"
            },
            "endTime": {
              "type": "string",
              "nullable": true,
              "format": "date-time"
            },
            "activityType": {
              "type": "string",
              "nullable": true
            },
            "displayStatus": {
              "type": "string"
            },
            "payload": {
              "type": "object"
            }
          },
          "required": [
            "type",
            "id",
            "title",
            "displayTime",
            "displayStatus",
            "payload"
          ]
        },
        "GetAgendaResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string",
              "example": "لیست برنامه با موفقیت دریافت شد"
            },
            "data": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/AgendaItemDto"
              }
            },
            "meta": {
              "type": "object",
              "properties": {
                "total": {
                  "type": "number"
                },
                "page": {
                  "type": "number"
                },
                "limit": {
                  "type": "number"
                },
                "pageCount": {
                  "type": "number"
                }
              }
            }
          },
          "required": [
            "message",
            "data",
            "meta"
          ]
        },
        "NextActionSuggestionDto": {
          "type": "object",
          "properties": {
            "suggestedType": {
              "nullable": true,
              "description": "null یعنی اقدامی که فعالیت نیست (action).",
              "enum": [
                "CALL",
                "VISIT",
                "MEETING",
                "AD",
                "INSPECTION",
                "TASK"
              ],
              "type": "string"
            },
            "suggestedGoal": {
              "type": "object",
              "properties": {
                "id": {
                  "type": "string"
                },
                "label": {
                  "type": "string"
                }
              },
              "required": [
                "id",
                "label"
              ]
            },
            "action": {
              "type": "string",
              "nullable": true,
              "description": "CREATE_REQUEST | CREATE_ESTATE | EDIT_ESTATE | ARCHIVE_ESTATE | CLOSE_LEAD | RECORD_DEAL"
            },
            "defaultDue": {
              "type": "string",
              "nullable": true,
              "description": "TODAY | TOMORROW | IN_3_DAYS | NEXT_WEEK | NONE"
            },
            "descriptionTemplate": {
              "type": "string"
            },
            "priority": {
              "type": "number"
            }
          },
          "required": [
            "suggestedType",
            "suggestedGoal",
            "action",
            "defaultDue",
            "descriptionTemplate",
            "priority"
          ]
        },
        "GetNextActionSuggestionsResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string",
              "example": "پیشنهادهای اقدام بعدی با موفقیت دریافت شد"
            },
            "data": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/NextActionSuggestionDto"
              }
            }
          },
          "required": [
            "message",
            "data"
          ]
        },
        "SuggestionsSummaryDto": {
          "type": "object",
          "properties": {
            "staleEstatesCount": {
              "type": "number"
            },
            "incompleteEstatesCount": {
              "type": "number"
            },
            "dealOpportunitiesCount": {
              "type": "number"
            },
            "staleFunnelLeadsCount": {
              "type": "number"
            }
          },
          "required": [
            "staleEstatesCount",
            "incompleteEstatesCount",
            "dealOpportunitiesCount",
            "staleFunnelLeadsCount"
          ]
        },
        "GetSuggestionsSummaryResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string",
              "example": "خلاصه پیشنهادها با موفقیت دریافت شد"
            },
            "data": {
              "$ref": "#/components/schemas/SuggestionsSummaryDto"
            }
          },
          "required": [
            "message",
            "data"
          ]
        },
        "AiSuggestionSettingsDto": {
          "type": "object",
          "properties": {
            "estatePinLimit": {
              "type": "number"
            },
            "staleEstateDays": {
              "type": "number"
            },
            "staleLeadDays": {
              "type": "number"
            },
            "requestSuspensionEnabled": {
              "type": "boolean"
            },
            "requestSuspensionDefaultDays": {
              "type": "number"
            },
            "weeklyTargetFiles": {
              "type": "number"
            },
            "weeklyTargetVisits": {
              "type": "number"
            },
            "weeklyTargetCalls": {
              "type": "number"
            },
            "weeklyTargetCustomers": {
              "type": "number"
            },
            "weeklyTargetFollowUps": {
              "type": "number"
            },
            "estateSuspensionEnabled": {
              "type": "boolean"
            },
            "estateSuspensionDefaultDays": {
              "type": "number"
            },
            "requestSuspensionStartedAt": {
              "format": "date-time",
              "type": "string",
              "nullable": true
            },
            "estateSuspensionStartedAt": {
              "format": "date-time",
              "type": "string",
              "nullable": true
            },
            "appointmentSmsEnabled": {
              "type": "boolean"
            },
            "appointmentSmsLeadMinutes": {
              "type": "number"
            },
            "appointmentSmsToCustomer": {
              "type": "boolean"
            },
            "appointmentSmsToOwner": {
              "type": "boolean"
            },
            "appointmentSmsToAdvisor": {
              "type": "boolean"
            }
          },
          "required": [
            "estatePinLimit",
            "staleEstateDays",
            "staleLeadDays",
            "requestSuspensionEnabled",
            "requestSuspensionDefaultDays",
            "weeklyTargetFiles",
            "weeklyTargetVisits",
            "weeklyTargetCalls",
            "weeklyTargetCustomers",
            "weeklyTargetFollowUps",
            "estateSuspensionEnabled",
            "estateSuspensionDefaultDays",
            "requestSuspensionStartedAt",
            "estateSuspensionStartedAt",
            "appointmentSmsEnabled",
            "appointmentSmsLeadMinutes",
            "appointmentSmsToCustomer",
            "appointmentSmsToOwner",
            "appointmentSmsToAdvisor"
          ]
        },
        "GetAiSuggestionSettingsResponseDto": {
          "type": "object",
          "properties": {
            "message": {
              "type": "string",
              "example": "تنظیمات با موفقیت دریافت شد"
            },
            "data": {
              "$ref": "#/components/schemas/AiSuggestionSettingsDto"
            }
          },
          "required": [
            "message",
            "data"
          ]
        },
        "UpdateAiSuggestionSettingsDto": {
          "type": "object",
          "properties": {
            "estatePinLimit": {
              "type": "number",
              "minimum": 0
            },
            "staleEstateDays": {
              "type": "number",
              "minimum": 1
            },
            "staleLeadDays": {
              "type": "number",
              "minimum": 1
            },
            "requestSuspensionEnabled": {
              "type": "boolean"
            },
            "requestSuspensionDefaultDays": {
              "type": "number",
              "minimum": 1
            },
            "weeklyTargetFiles": {
              "type": "number",
              "minimum": 0
            },
            "weeklyTargetVisits": {
              "type": "number",
              "minimum": 0
            },
            "weeklyTargetCalls": {
              "type": "number",
              "minimum": 0
            },
            "weeklyTargetCustomers": {
              "type": "number",
              "minimum": 0
            },
            "weeklyTargetFollowUps": {
              "type": "number",
              "minimum": 0
            },
            "weeklyTargetInspections": {
              "type": "number",
              "minimum": 0
            },
            "weeklyTargetAds": {
              "type": "number",
              "minimum": 0
            },
            "weeklyTargetMeetings": {
              "type": "number",
              "minimum": 0
            },
            "weeklyTargetOther": {
              "type": "number",
              "minimum": 0
            },
            "weeklyTargetDeals": {
              "type": "number",
              "minimum": 0
            },
            "weeklyTargetCommission": {
              "type": "number",
              "minimum": 0
            },
            "estateSuspensionEnabled": {
              "type": "boolean"
            },
            "estateSuspensionDefaultDays": {
              "type": "number",
              "minimum": 1
            },
            "appointmentSmsEnabled": {
              "type": "boolean"
            },
            "appointmentSmsLeadMinutes": {
              "type": "number",
              "enum": [
                60,
                120,
                180,
                1440
              ]
            },
            "appointmentSmsToCustomer": {
              "type": "boolean"
            },
            "appointmentSmsToOwner": {
              "type": "boolean"
            },
            "appointmentSmsToAdvisor": {
              "type": "boolean"
            }
          }
        },
        "ReportTargetRowDto": {
          "type": "object",
          "properties": {
            "commission": {
              "type": "number",
              "nullable": true,
              "minimum": 0,
              "description": "کمیسیون به تومان"
            },
            "deals": {
              "type": "number",
              "nullable": true,
              "minimum": 0
            },
            "meetings": {
              "type": "number",
              "nullable": true,
              "minimum": 0
            },
            "visits": {
              "type": "number",
              "nullable": true,
              "minimum": 0
            },
            "files": {
              "type": "number",
              "nullable": true,
              "minimum": 0
            },
            "advisorId": {
              "type": "string",
              "nullable": true,
              "description": "خالی = کل دفتر"
            }
          }
        },
        "ReportGoalsDto": {
          "type": "object",
          "properties": {
            "commission": {
              "type": "number",
              "nullable": true,
              "minimum": 0,
              "description": "کمیسیون به تومان"
            },
            "deals": {
              "type": "number",
              "nullable": true,
              "minimum": 0
            },
            "meetings": {
              "type": "number",
              "nullable": true,
              "minimum": 0
            },
            "visits": {
              "type": "number",
              "nullable": true,
              "minimum": 0
            },
            "files": {
              "type": "number",
              "nullable": true,
              "minimum": 0
            }
          }
        },
        "SaveReportTargetsDto": {
          "type": "object",
          "properties": {
            "month": {
              "type": "string",
              "description": "ماه شمسی «YYYY-MM»"
            },
            "rows": {
              "type": "array",
              "items": {
                "$ref": "#/components/schemas/ReportTargetRowDto"
              }
            },
            "defaults": {
              "description": "پیش‌فرض مشاوری که هدف جدا ندارد",
              "allOf": [
                {
                  "$ref": "#/components/schemas/ReportGoalsDto"
                }
              ]
            }
          },
          "required": [
            "month",
            "rows"
          ]
        },
        "WebsitePageViewDto": {
          "type": "object",
          "properties": {
            "visitorId": {
              "type": "string",
              "pattern": "^[\\w-]{8,64}$",
              "description": "The random id the site keeps in the browser"
            },
            "path": {
              "type": "string",
              "maxLength": 300,
              "pattern": "^\\/",
              "example": "/listings"
            },
            "entry": {
              "type": "boolean",
              "description": "The first page of this visit"
            },
            "referrer": {
              "type": "string",
              "maxLength": 500,
              "description": "The page before, when it was elsewhere"
            }
          },
          "required": [
            "visitorId",
            "path"
          ]
        },
        "SendWebsiteOtpDto": {
          "type": "object",
          "properties": {
            "phoneNumber": {
              "type": "string",
              "example": "09121234567"
            }
          },
          "required": [
            "phoneNumber"
          ]
        },
        "VerifyWebsiteOtpDto": {
          "type": "object",
          "properties": {
            "phoneNumber": {
              "type": "string"
            },
            "code": {
              "type": "string",
              "maxLength": 10
            }
          },
          "required": [
            "phoneNumber",
            "code"
          ]
        },
        "WebsiteCareerDto": {
          "type": "object",
          "properties": {
            "token": {
              "type": "string",
              "description": "The form token from otp/verify"
            },
            "firstName": {
              "type": "string",
              "maxLength": 60
            },
            "lastName": {
              "type": "string",
              "maxLength": 60
            },
            "description": {
              "type": "string",
              "maxLength": 1500
            },
            "experience": {
              "type": "string",
              "enum": [
                "none",
                "lt2",
                "2to5",
                "gt5"
              ]
            },
            "specialties": {
              "type": "array",
              "items": {
                "type": "string",
                "enum": [
                  "residential",
                  "commercial",
                  "land",
                  "rent",
                  "presale",
                  "villa"
                ]
              }
            },
            "email": {
              "type": "string",
              "maxLength": 120
            },
            "areas": {
              "type": "string",
              "maxLength": 300
            },
            "resumeKey": {
              "type": "string",
              "description": "The key from a resume upload"
            }
          },
          "required": [
            "token",
            "firstName",
            "experience"
          ]
        },
        "WebsiteBuyRequestDto": {
          "type": "object",
          "properties": {
            "token": {
              "type": "string",
              "description": "The form token from otp/verify"
            },
            "firstName": {
              "type": "string",
              "maxLength": 60
            },
            "lastName": {
              "type": "string",
              "maxLength": 60
            },
            "description": {
              "type": "string",
              "maxLength": 1500
            },
            "dealType": {
              "enum": [
                "FOR_SALE",
                "FOR_RENT",
                "PARTICIPATION",
                "PRE_SALE"
              ],
              "type": "string"
            },
            "propertyTypeId": {
              "type": "string",
              "format": "uuid"
            },
            "regions": {
              "maxItems": 15,
              "description": "Region names or paths («منطقه ۳ › ونک»)",
              "type": "array",
              "items": {
                "type": "string",
                "maxLength": 200
              }
            },
            "timeline": {
              "type": "string",
              "maxLength": 20,
              "description": "The panel's «زمان خرید» value"
            },
            "advisorCode": {
              "type": "number",
              "minimum": 1,
              "description": "Sent from an advisor's page (/a/{code}): it goes straight to them"
            },
            "minPrice": {
              "type": "number",
              "minimum": 0,
              "maximum": 1000000000000000
            },
            "maxPrice": {
              "type": "number",
              "minimum": 0,
              "maximum": 1000000000000000
            },
            "minRahn": {
              "type": "number",
              "minimum": 0,
              "maximum": 1000000000000000
            },
            "maxRahn": {
              "type": "number",
              "minimum": 0,
              "maximum": 1000000000000000
            },
            "minEjare": {
              "type": "number",
              "minimum": 0,
              "maximum": 1000000000000000
            },
            "maxEjare": {
              "type": "number",
              "minimum": 0,
              "maximum": 1000000000000000
            },
            "minMetrage": {
              "type": "number",
              "minimum": 1,
              "maximum": 1000000
            },
            "maxMetrage": {
              "type": "number",
              "minimum": 1,
              "maximum": 1000000
            },
            "roomCount": {
              "type": "number",
              "minimum": 0,
              "maximum": 20
            }
          },
          "required": [
            "token",
            "firstName",
            "dealType",
            "propertyTypeId"
          ]
        },
        "WebsiteSellEstateDto": {
          "type": "object",
          "properties": {
            "token": {
              "type": "string",
              "description": "The form token from otp/verify"
            },
            "firstName": {
              "type": "string",
              "maxLength": 60
            },
            "lastName": {
              "type": "string",
              "maxLength": 60
            },
            "description": {
              "type": "string",
              "maxLength": 1500
            },
            "dealType": {
              "enum": [
                "FOR_SALE",
                "FOR_RENT",
                "PARTICIPATION",
                "PRE_SALE"
              ],
              "type": "string"
            },
            "propertyTypeId": {
              "type": "string",
              "format": "uuid"
            },
            "region": {
              "type": "string",
              "maxLength": 200,
              "description": "Region name or path"
            },
            "address": {
              "type": "string",
              "maxLength": 400,
              "description": "Exact address; never public"
            },
            "photoKeys": {
              "maxItems": 10,
              "description": "Keys from photo uploads, at most 10",
              "type": "array",
              "items": {
                "type": "string"
              }
            },
            "posterKey": {
              "type": "string",
              "description": "The cover photo key (else the first)"
            },
            "advisorCode": {
              "type": "number",
              "minimum": 1,
              "description": "Sent from an advisor's page (/a/{code}): it goes straight to them"
            },
            "metrage": {
              "type": "number",
              "minimum": 1,
              "maximum": 1000000
            },
            "roomCount": {
              "type": "number",
              "minimum": 0,
              "maximum": 20
            },
            "floor": {
              "type": "string",
              "maxLength": 20
            },
            "buildYear": {
              "type": "number",
              "minimum": 1300,
              "maximum": 1500
            },
            "parkingCount": {
              "type": "number",
              "minimum": 0,
              "maximum": 50
            },
            "totalPrice": {
              "type": "number",
              "minimum": 0,
              "maximum": 1000000000000000
            },
            "rahnPrice": {
              "type": "number",
              "minimum": 0,
              "maximum": 1000000000000000
            },
            "ejarePrice": {
              "type": "number",
              "minimum": 0,
              "maximum": 1000000000000000
            },
            "isExchangeable": {
              "type": "boolean"
            }
          },
          "required": [
            "token",
            "firstName",
            "dealType",
            "propertyTypeId",
            "region",
            "address",
            "metrage"
          ]
        },
        "WebsiteVisitRequestDto": {
          "type": "object",
          "properties": {
            "token": {
              "type": "string",
              "description": "The form token from otp/verify"
            },
            "firstName": {
              "type": "string",
              "maxLength": 60
            },
            "lastName": {
              "type": "string",
              "maxLength": 60
            },
            "description": {
              "type": "string",
              "maxLength": 1500
            },
            "estateId": {
              "type": "string",
              "format": "uuid"
            },
            "preferredDay": {
              "type": "string",
              "enum": [
                "ANY",
                "TODAY",
                "TOMORROW",
                "THIS_WEEK"
              ]
            },
            "preferredTime": {
              "type": "string",
              "enum": [
                "ANY",
                "MORNING",
                "AFTERNOON",
                "EVENING"
              ]
            }
          },
          "required": [
            "token",
            "firstName",
            "estateId",
            "preferredDay",
            "preferredTime"
          ]
        },
        "SiteSignInDto": {
          "type": "object",
          "properties": {}
        },
        "SiteProfileDto": {
          "type": "object",
          "properties": {}
        },
        "SaveEstateDto": {
          "type": "object",
          "properties": {}
        },
        "WebsiteSubmissionIdDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "format": "uuid"
            }
          },
          "required": [
            "id"
          ]
        },
        "VisitHandledDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "format": "uuid"
            },
            "action": {
              "type": "string",
              "enum": [
                "VISIT",
                "ACTIVITY"
              ]
            }
          },
          "required": [
            "id",
            "action"
          ]
        },
        "AssignWebsiteSubmissionDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "format": "uuid"
            },
            "advisorId": {
              "type": "string",
              "format": "uuid"
            },
            "sendSms": {
              "type": "boolean",
              "description": "Tell the visitor by SMS who their advisor is (the panel forms' «پیامک»).",
              "default": true
            }
          },
          "required": [
            "id",
            "advisorId"
          ]
        },
        "InviteWebsiteCareerDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "format": "uuid"
            },
            "note": {
              "type": "string",
              "maxLength": 500
            }
          },
          "required": [
            "id"
          ]
        },
        "RejectWebsiteSubmissionDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "format": "uuid"
            },
            "reason": {
              "type": "string",
              "enum": [
                "SPAM",
                "DUPLICATE",
                "IRRELEVANT",
                "OTHER"
              ]
            },
            "note": {
              "type": "string",
              "maxLength": 500
            }
          },
          "required": [
            "id",
            "reason"
          ]
        },
        "SaveBlogPostDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "format": "uuid",
              "description": "Editing this post (none = a new one)"
            },
            "title": {
              "type": "string",
              "maxLength": 200
            },
            "slug": {
              "type": "string",
              "description": "URL part; made from the title when empty"
            },
            "excerpt": {
              "type": "string",
              "maxLength": 600
            },
            "category": {
              "type": "string",
              "enum": [
                "property",
                "legal"
              ]
            },
            "format": {
              "type": "string",
              "enum": [
                "text",
                "video"
              ]
            },
            "authorName": {
              "type": "string",
              "maxLength": 80
            },
            "body": {
              "type": "object",
              "description": "The editor's document"
            },
            "minutes": {
              "type": "number",
              "minimum": 1,
              "maximum": 600,
              "description": "Minutes; empty = from the text"
            },
            "cover": {
              "type": "string",
              "maxLength": 1000
            },
            "videoUrl": {
              "type": "string",
              "maxLength": 1000
            },
            "authorRole": {
              "type": "string",
              "maxLength": 80
            },
            "publish": {
              "type": "boolean",
              "description": "true: published (now, or at `publishedAt`); false: a draft."
            },
            "publishedAt": {
              "type": "string"
            }
          },
          "required": [
            "title",
            "excerpt",
            "category",
            "format",
            "authorName",
            "body",
            "publish"
          ]
        },
        "PublishToggleDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "format": "uuid"
            },
            "publish": {
              "type": "boolean"
            }
          },
          "required": [
            "id",
            "publish"
          ]
        },
        "BlogIdDto": {
          "type": "object",
          "properties": {
            "id": {
              "type": "string",
              "format": "uuid"
            }
          },
          "required": [
            "id"
          ]
        },
        "UpdateGuideDto": {
          "type": "object",
          "properties": {}
        },
        "UpdateAdvisorBioDto": {
          "type": "object",
          "properties": {}
        }
      }
    }
  },
  "customOptions": {}
};
  url = options.swaggerUrl || url
  let urls = options.swaggerUrls
  let customOptions = options.customOptions
  let spec1 = options.swaggerDoc
  let swaggerOptions = {
    spec: spec1,
    url: url,
    urls: urls,
    dom_id: '#swagger-ui',
    deepLinking: true,
    presets: [
      SwaggerUIBundle.presets.apis,
      SwaggerUIStandalonePreset
    ],
    plugins: [
      SwaggerUIBundle.plugins.DownloadUrl
    ],
    layout: "StandaloneLayout"
  }
  for (let attrname in customOptions) {
    swaggerOptions[attrname] = customOptions[attrname];
  }
  let ui = SwaggerUIBundle(swaggerOptions)

  if (customOptions.initOAuth) {
    ui.initOAuth(customOptions.initOAuth)
  }

  if (customOptions.authAction) {
    ui.authActions.authorize(customOptions.authAction)
  }
  
  window.ui = ui
}
